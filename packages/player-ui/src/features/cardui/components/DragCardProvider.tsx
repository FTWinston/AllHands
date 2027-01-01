import { DndContext, DragEndEvent, DragMoveEvent, DragOverEvent, DragStartEvent, Over, useSensor, PointerSensor, useSensors, pointerWithin, CollisionDetection, getClientRect } from '@dnd-kit/core';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { UICardDefinition } from 'common-ui/features/cards/types/UICardDefinition';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { sounds } from 'common-ui/features/sound/sounds';
import { vibrate, vibrations } from 'common-ui/features/sound/vibrate';
import { createContext, useState, useContext, PropsWithChildren, RefObject, useEffect, useRef, useCallback, useMemo } from 'react';
import { useCardRefused } from 'src/hooks/useCardRefused';
import { usePaused } from 'src/hooks/usePaused';
import { dragAccessibility } from '../utils/dragAccessibility';
import { focusHand } from '../utils/focusHand';
import { moveBetweenCards } from '../utils/moveBetweenCards';
import { CardDropEffect, DroppedCardEffect } from './CardDropEffect';
import { DragArrow } from './DragArrow';
import styles from './DragCardProvider.module.css';
import { HeldCardBar } from './HeldCardBar';

export type ActiveCardInfo = {
    id: number;
    targetType: CardTargetType;
    cardType: CardType;
    isAlternateDrag?: false;
    isDamaged?: boolean;
    isPriority?: boolean;
    /** Traits this card has gained, on top of its definition's. */
    extraTraits?: Partial<Record<CardTrait, ExtraTraitType>>;
    /** What has been added to this card's parameters. */
    modifiers?: Partial<Record<string, number>> | null;
    /** How much power this card costs, with any modifiers. */
    cost?: number;
    /** Whether there isn't enough power to play this card. */
    isUnaffordable?: boolean;
    /** Whether this card can't be played now, for reasons other than its cost (see CardUI's `getCardProblem`). */
    isBlocked?: boolean;
    /** Whether it's somewhere other than a hand, such as in a weapon slot, so it can't be discarded. */
    isNotInHand?: boolean;
    /** For cards that are not card definitions, what they show. */
    definition?: UICardDefinition;
};

/** Repair capacity, which is spent on a system like a card would be, though it isn't one. */
type ActiveRepairInfo = {
    targetType: 'system';
    isAlternateDrag: true;
};

export type ActiveInfo = ActiveCardInfo | ActiveRepairInfo;

type DragPosition = {
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
};

export type DragDisplayMode = 'arrow' | 'card' | 'none';

function getDragDisplayMode(activeCard: ActiveInfo | null): DragDisplayMode {
    if (!activeCard) return 'none';
    if (activeCard.isAlternateDrag) return 'arrow';
    switch (activeCard.targetType) {
        case 'no-target':
        case 'choice':
            return 'card';
        // The helm map shows where a location card will go, or which ship a ship card will be played on.
        case 'location':
        case 'ship':
            return 'none';
        default:
            return 'arrow';
    }
}

type DroppedCard = Pick<ActiveCardInfo, 'id' | 'cardType'>;

/** A card that has been played, which the server might yet refuse. */
type PlayedCard = {
    name: string;
    /** Whether it was already said to be refused, as that could be told without the server. */
    isRefused: boolean;
    stopSound?: () => void;
};

type DragContextValue = {
    /** The card being dragged, or that was picked up by tapping (see `isHeld`). */
    activeCard: ActiveInfo | null;
    /** Whether the active card was picked up by tapping, or with a keyboard, so is played by pressing a target rather than being dropped on one. */
    isHeld?: boolean;
    /** A card that was just played, which stays hidden while its drop effect shows, rather than returning to the hand until the server removes it. */
    droppedCard: DroppedCard | null;
    overTargetId: string | null;
    dragDisplayMode: DragDisplayMode;
};

export const ActiveCardContext = createContext<DragContextValue>({ activeCard: null, droppedCard: null, overTargetId: null, dragDisplayMode: 'none' });

/** Something a card can be played on. */
export type CardTarget = {
    targetType: CardTargetType | 'any';
    canAcceptCard?: (card: ActiveCardInfo) => boolean;
    /** For something made up of smaller targets, finds the id of the one at a point in the window, or null if there isn't one there that takes the card. */
    findTargetAt?: (point: Vector2D) => string | null;
};

/** The id of the target a card is over, which is one of its smaller targets if it's made up of them. */
function getOverTargetId(over: Over, pointer: Vector2D): string | null {
    const target = over.data.current as CardTarget | undefined;
    return target?.findTargetAt ? target.findTargetAt(pointer) : String(over.id);
}

type TapToPlay = {
    /** Picks a card up, for a target to be pressed next. */
    hold: (card: ActiveInfo) => void;
    /** Puts the held card back, by default returning to where it was picked up from. */
    release: (returnFocus?: boolean) => void;
    /** Plays the held card, or one that needn't be held as it isn't aimed at anything, showing it where the element is. */
    playOn: (card: ActiveInfo, targetId: string, target: CardTarget, element: Element) => void;
    /** Marks a target as the one the held card would be played on, without playing it yet, so its effect can be shown first. */
    chooseTarget: (targetId: string | null) => void;
    /** Makes a target known, returning how to forget it. */
    registerTarget: (targetId: string, target: CardTarget) => () => void;
    /** Finds a target of a type that would take a card, or one in particular. */
    findTarget: (card: ActiveCardInfo, targetType: CardTarget['targetType'], targetId?: string) => [id: string, target: CardTarget] | undefined;
    /** Whether there's anything that would take a card to spend it, rather than play or discard it. */
    canSpend: (card: ActiveCardInfo) => boolean;
    /** Looks again at which target the card being dragged is over, for when what's under the pointer has changed without it moving. */
    recheckTarget: () => void;
};

/** For playing cards without dragging them, and for targets to say when they change. It never changes, so using it doesn't cause a render. */
const TapToPlayContext = createContext<TapToPlay>({
    hold: () => {},
    release: () => {},
    playOn: () => {},
    chooseTarget: () => {},
    registerTarget: () => () => {},
    findTarget: () => undefined,
    canSpend: () => false,
    recheckTarget: () => {},
});

export const useTapToPlay = () => useContext(TapToPlayContext);
export const useIsHeld = () => useContext(ActiveCardContext).isHeld === true;

/**
 * Whether a target takes a card. Damaged cards can only be discarded ('any'), and campaign cards, or those that aren't in a hand, can only be played.
 * Repair capacity isn't a card, so nothing that's particular about which cards it takes will take it.
 */
export const canPlayOn = (card: ActiveInfo, { targetType, canAcceptCard }: CardTarget) => card.isAlternateDrag
    ? (targetType === card.targetType || targetType === 'any') && canAcceptCard === undefined
    : (card.isDamaged ? targetType === 'any' : (targetType === card.targetType || (targetType === 'any' && !card.isPriority && !card.isNotInHand)))
        && (canAcceptCard === undefined || canAcceptCard(card));

export const useActiveCard = () => useContext(ActiveCardContext).activeCard;
export const useIsOverValidTarget = () => useContext(ActiveCardContext).overTargetId !== null;
export const useOverTargetId = () => useContext(ActiveCardContext).overTargetId;
export const useDragDisplayMode = () => useContext(ActiveCardContext).dragDisplayMode;
export const useDroppedCard = () => useContext(ActiveCardContext).droppedCard;

// Custom collision detection that respects overflow:hidden clipping on the immediate parent container.
// This prevents drop targets clipped by overflow:hidden (e.g. hex cells at the edge of the map)
// from being considered valid when the pointer is outside the clipping container.
const clippedPointerWithin: CollisionDetection = (args) => {
    const collisions = pointerWithin(args);
    const { pointerCoordinates, droppableContainers } = args;

    if (!pointerCoordinates) return collisions;

    return collisions.filter((collision) => {
        const container = droppableContainers.find(c => c.id === collision.id);
        const node = container?.node.current;
        if (!node) return true;

        // Check the nearest overflow:hidden ancestor only
        let parent = node.parentElement;
        while (parent) {
            const overflow = getComputedStyle(parent).overflow;
            if (overflow === 'hidden' || overflow === 'clip') {
                const parentRect = parent.getBoundingClientRect();
                return pointerCoordinates.x >= parentRect.left
                    && pointerCoordinates.x <= parentRect.right
                    && pointerCoordinates.y >= parentRect.top
                    && pointerCoordinates.y <= parentRect.bottom;
            }
            parent = parent.parentElement;
        }
        return true;
    });
};

// These are kept out of the provider, as it renders on every move of the pointer, and dnd-kit re-renders every card and target when it's given different options.

/** You must move the touch 100 pixels to start a drag, so you can see focused cards nicely. */
const pointerSensorOptions = { activationConstraint: { distance: 100 } };
const measuring = { droppable: { measure: getClientRect } };

const clearFocus = () => {
    if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
    }
};

/** The target that cards are discarded on. */
export const discardTargetId = 'discard';

/** Marks a hand of cards, which is where focus goes once one of them has been played. The arrow keys move between its cards. */
export const handAttributes = { 'data-card-hand': true, 'tabIndex': -1, 'role': 'group', 'aria-label': 'Hand', 'onKeyDown': moveBetweenCards } as const;

type Props = PropsWithChildren<{
    onCardDropped: (cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => void;
    onAlternateDrop?: (targetId: string) => void;
    /** Skips briefly showing played cards where they were dropped, e.g. where they are shown in a slot instead. */
    noDropEffect?: boolean;
}>;

export const DragCardProvider = ({ children, onCardDropped, onAlternateDrop, noDropEffect }: Props) => {
    const [draggedCard, setDraggedCard] = useState<ActiveInfo | null>(null);
    const [heldCard, setHeldCard] = useState<ActiveInfo | null>(null);
    const activeCard = draggedCard ?? heldCard;
    const isHeld = draggedCard === null && heldCard !== null;
    const isPaused = usePaused();

    const [overTargetId, setOverTargetId] = useState<string | null>(null);
    const [isOverDisabledTarget, setIsOverDisabledTarget] = useState(false);
    const [overTargetCenter, setOverTargetCenter] = useState<{ x: number; y: number } | null>(null);
    const [dragPosition, setDragPosition] = useState<DragPosition | null>(null);
    const [droppedCardEffect, setDroppedCardEffect] = useState<DroppedCardEffect | null>(null);
    const [droppedCard, setDroppedCard] = useState<DroppedCard | null>(null);

    // What the dragged card is over, and where the pointer is. dnd-kit only says where that is when detecting collisions:
    // how far it says a card has been dragged isn't always how far the pointer has moved, as it allows for the card's place in the hand changing.
    const overRef = useRef<Over | null>(null);
    const pointerRef = useRef<Vector2D>({ x: 0, y: 0 });
    const detectCollisions = useCallback<CollisionDetection>((args) => {
        pointerRef.current = args.pointerCoordinates ?? pointerRef.current;
        return clippedPointerWithin(args);
    }, []);

    /** The last play of each card, by its id. */
    const playedCards = useRef(new Map<number, PlayedCard>());
    /** The name of the card that the server refused, if none has been played since. */
    const [refusedCardName, setRefusedCardName] = useState<string | null>(null);

    // Store the initial pointer position so we can compute current pointer = initialPointer + delta
    const initialPointerRef = useRef({ x: 0, y: 0 });

    /** Plays a card on a target, if it takes it, showing it at a position in the window. */
    const play = (card: ActiveInfo, targetId: string, target: CardTarget, position: { x: number; y: number } | null) => {
        if (card.isAlternateDrag) {
            if (onAlternateDrop) {
                sounds.cardPlayed();
                onAlternateDrop(targetId);
            }
            return;
        }

        const { targetType } = target;
        if (canPlayOn(card, target)) {
            // The server will refuse this, so say so straight away.
            const isRefused = targetType !== 'any' && !!(card.isDamaged || card.isUnaffordable || card.isBlocked);
            const played: PlayedCard = { name: (card.definition ?? getCardDefinition(card.cardType)).name, isRefused };

            if (targetType === 'any') {
                sounds.cardDiscarded();
            } else if (isRefused) {
                sounds.refused();
            } else {
                played.stopSound = sounds.cardPlayed();
            }
            vibrate(vibrations.cardDropped);

            playedCards.current.set(card.id, played);
            setRefusedCardName(null);

            onCardDropped(card.id, card.cardType, targetType as CardTargetType, targetId);

            if (position && targetType !== 'weapon-slot' && !noDropEffect) {
                setDroppedCardEffect({ id: card.id, cardType: card.cardType, definition: card.definition, ...position });

                // A card the server will refuse is left to return to the hand.
                setDroppedCard(isRefused ? null : { id: card.id, cardType: card.cardType });
            }
        } else if (targetType === card.targetType) {
            // The right kind of target, but it won't take this card.
            sounds.refused();
        }
    };

    // By now the card has been shown and heard being played, so take that back. It may also have left the hand for another reason, or another card may have been played, which stays as it is.
    useCardRefused((cardId) => {
        const played = playedCards.current.get(cardId);
        if (!played || played.isRefused) {
            return;
        }

        played.stopSound?.();
        sounds.refused();
        setRefusedCardName(played.name);
        setDroppedCard(current => current?.id === cardId ? null : current);
        setDroppedCardEffect(current => current?.id === cardId ? null : current);
    });

    // Kept in a ref, so that what's given out below never changes.
    const playRef = useRef(play);
    playRef.current = play;

    const targets = useRef(new Map<string, CardTarget>());
    const heldFrom = useRef<HTMLElement | null>(null);

    const tapToPlay = useMemo<TapToPlay>(() => {
        const letGo = () => {
            setHeldCard(null);
            setOverTargetId(null);
        };

        return {
            hold: (card) => {
                heldFrom.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                setOverTargetId(null);
                setHeldCard(card);
                vibrate(vibrations.cardPickedUp);
            },
            release: (returnFocus = true) => {
                letGo();
                if (returnFocus) {
                    heldFrom.current?.focus();
                }
            },
            playOn: (card, targetId, target, element) => {
                const rect = element.getBoundingClientRect();
                playRef.current(card, targetId, target, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
                letGo();
                // The card that was focused is on its way out, and focusing the next one would zoom it in.
                focusHand();
            },
            chooseTarget: setOverTargetId,
            registerTarget: (targetId, target) => {
                targets.current.set(targetId, target);
                return () => {
                    if (targets.current.get(targetId) === target) {
                        targets.current.delete(targetId);
                    }
                };
            },
            findTarget: (card, targetType, targetId) => [...targets.current].find(([id, target]) => target.targetType === targetType
                && (targetId === undefined || id === targetId)
                && canPlayOn(card, target)),
            canSpend: card => [...targets.current].some(([id, target]) => target.targetType === 'any' && id !== discardTargetId && canPlayOn(card, target)),
            recheckTarget: () => {
                if (overRef.current) {
                    setOverTargetId(getOverTargetId(overRef.current, pointerRef.current));
                }
            },
        };
    }, []);

    // Nothing can be played while the game is paused.
    useEffect(() => {
        if (isPaused) {
            tapToPlay.release(false);
        }
    }, [isPaused, tapToPlay]);

    useEffect(() => {
        if (!isHeld) {
            return;
        }

        const cancel = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                tapToPlay.release();
            }
        };
        document.addEventListener('keydown', cancel);
        return () => document.removeEventListener('keydown', cancel);
    }, [isHeld, tapToPlay]);

    const handleDragStart = (event: DragStartEvent) => {
        tapToPlay.release(false);

        const data = event.active.data.current as ActiveInfo | undefined;
        if (data) {
            setDraggedCard(data);
            vibrate(vibrations.cardPickedUp);
        }

        const pointerEvent = event.activatorEvent as PointerEvent;
        initialPointerRef.current = { x: pointerEvent.clientX, y: pointerEvent.clientY };

        // Arrow starts from below the center of dragged element
        const rect = event.active.rect.current.initial;
        const startX = rect ? rect.left + rect.width / 2 : pointerEvent.clientX;
        const startY = rect ? rect.top + 2 * rect.height / 3 : pointerEvent.clientY;

        setDragPosition({
            startX,
            startY,
            currentX: pointerEvent.clientX,
            currentY: pointerEvent.clientY,
        });

        // Blur the currently focused element, because another card might be focused.
        clearFocus();
    };

    const handleDragMove = useCallback((event: DragMoveEvent) => {
        const currentX = initialPointerRef.current.x + event.delta.x;
        const currentY = initialPointerRef.current.y + event.delta.y;
        setDragPosition(prev => prev && ({
            ...prev,
            currentX,
            currentY,
        }));
        tapToPlay.recheckTarget();
    }, [tapToPlay]);

    const handleDragOver = (event: DragOverEvent) => {
        // Check if we're over a valid (not disabled) drop target
        const isValid = !!event.over && !event.over.disabled;
        overRef.current = isValid ? event.over : null;
        setOverTargetId(isValid ? getOverTargetId(event.over!, pointerRef.current) : null);
        setIsOverDisabledTarget(!!event.over && event.over.disabled);

        if (isValid && event.over?.rect) {
            const arrowTarget = (event.over.data.current?.arrowTargetRef as RefObject<Element | null> | undefined)?.current;
            const rect = arrowTarget?.getBoundingClientRect() ?? event.over.rect;
            setOverTargetCenter({ x: rect.left + rect.width / 2, y: rect.top + 2 * rect.height / 3 });
        } else {
            setOverTargetCenter(null);
        }
    };

    const handleDragEnd = (event: DragEndEvent) => {
        const target = event.over?.data.current as CardTarget | undefined;
        const targetId = event.over && getOverTargetId(event.over, pointerRef.current);
        if (targetId && target && draggedCard) {
            play(draggedCard, targetId, target, dragPosition && { x: dragPosition.currentX, y: dragPosition.currentY });
        }

        // Blur the currently focused element (which is the dragged element)
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        overRef.current = null;
        setOverTargetId(null);
        setIsOverDisabledTarget(false);
        setOverTargetCenter(null);
        setDraggedCard(null);
        setDragPosition(null);
    };

    const handleDragCancel = () => {
        // Blur the currently focused element.
        clearFocus();

        overRef.current = null;
        setOverTargetId(null);
        setIsOverDisabledTarget(false);
        setOverTargetCenter(null);
        setDraggedCard(null);
        setDragPosition(null);
    };

    const sensors = useSensors(useSensor(PointerSensor, pointerSensorOptions));

    // The provider re-renders on every move of the pointer, which mustn't re-render everything that uses this context.
    const contextValue = useMemo(
        () => ({ activeCard, isHeld, droppedCard, overTargetId, dragDisplayMode: isHeld ? 'none' : getDragDisplayMode(activeCard) }),
        [activeCard, isHeld, droppedCard, overTargetId]
    );

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={detectCollisions}
            measuring={measuring}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
            accessibility={dragAccessibility}
        >
            <ActiveCardContext.Provider value={contextValue}>
                <TapToPlayContext.Provider value={tapToPlay}>
                    {/* Before the targets, so that they're what a keyboard gets to next. */}
                    {isHeld && heldCard && <HeldCardBar card={heldCard} />}
                    {children}
                </TapToPlayContext.Provider>
                <div role="status" className={styles.refusal}>{refusedCardName !== null && `Couldn't use ${refusedCardName}`}</div>
                {activeCard && !isHeld && dragPosition && getDragDisplayMode(activeCard) === 'arrow' && (
                    <DragArrow
                        startX={dragPosition.startX}
                        startY={dragPosition.startY}
                        endX={overTargetCenter?.x ?? dragPosition.currentX}
                        endY={overTargetCenter?.y ?? dragPosition.currentY}
                        targetState={overTargetId ? (activeCard.isAlternateDrag ? 'alternate' : 'card') : isOverDisabledTarget ? 'invalid' : 'none'}
                    />
                )}
                {droppedCardEffect && (
                    <CardDropEffect
                        key={droppedCardEffect.id}
                        effect={droppedCardEffect}
                        onComplete={() => {
                            setDroppedCardEffect(null);
                            setDroppedCard(null);
                        }}
                    />
                )}
            </ActiveCardContext.Provider>
        </DndContext>
    );
};
