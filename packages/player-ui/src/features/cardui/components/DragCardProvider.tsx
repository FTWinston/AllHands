import { DndContext, DragEndEvent, DragMoveEvent, DragOverEvent, DragStartEvent, useSensor, PointerSensor, useSensors, pointerWithin, CollisionDetection, getClientRect } from '@dnd-kit/core';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { UICardDefinition } from 'common-ui/features/cards/types/UICardDefinition';
import { sounds } from 'common-ui/features/sound/sounds';
import { vibrate, vibrations } from 'common-ui/features/sound/vibrate';
import { createContext, useState, useContext, PropsWithChildren, RefObject, useRef, useCallback, useMemo } from 'react';
import { CardDropEffect, DroppedCardEffect } from './CardDropEffect';
import { DragArrow } from './DragArrow';

export type ActiveCardInfo = {
    id: number;
    targetType: CardTargetType;
    cardType: CardType;
    isAlternateDrag?: boolean;
    isDamaged?: boolean;
    isPriority?: boolean;
    /** Traits this card has gained, on top of its definition's. */
    extraTraits?: Partial<Record<CardTrait, ExtraTraitType>>;
    /** How much power this card costs, with any modifiers. */
    cost?: number;
    /** Whether there isn't enough power to play this card. */
    isUnaffordable?: boolean;
    /** Whether this card can't be played now, for reasons other than its cost (see CardUI's `isCardPlayable`). */
    isBlocked?: boolean;
    /** For cards that are not card definitions, what they show. */
    definition?: UICardDefinition;
};

type DragPosition = {
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
};

export type DragDisplayMode = 'arrow' | 'card' | 'none';

function getDragDisplayMode(activeCard: ActiveCardInfo | null): DragDisplayMode {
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

type DragContextValue = {
    activeCard: ActiveCardInfo | null;
    /** A card that was just played, which stays hidden while its drop effect shows, rather than returning to the hand until the server removes it. */
    droppedCard: DroppedCard | null;
    overTargetId: string | null;
    dragDisplayMode: DragDisplayMode;
};

export const ActiveCardContext = createContext<DragContextValue>({ activeCard: null, droppedCard: null, overTargetId: null, dragDisplayMode: 'none' });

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

const clearFocus = () => {
    if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
    }
};

type Props = PropsWithChildren<{
    onCardDropped: (cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => void;
    onAlternateDrop?: (targetId: string) => void;
    /** Skips briefly showing played cards where they were dropped, e.g. where they are shown in a slot instead. */
    noDropEffect?: boolean;
}>;

export const DragCardProvider = ({ children, onCardDropped, onAlternateDrop, noDropEffect }: Props) => {
    const [activeCard, setActiveCard] = useState<ActiveCardInfo | null>(null);
    const [overTargetId, setOverTargetId] = useState<string | null>(null);
    const [isOverDisabledTarget, setIsOverDisabledTarget] = useState(false);
    const [overTargetCenter, setOverTargetCenter] = useState<{ x: number; y: number } | null>(null);
    const [dragPosition, setDragPosition] = useState<DragPosition | null>(null);
    const [droppedCardEffect, setDroppedCardEffect] = useState<DroppedCardEffect | null>(null);
    const [droppedCard, setDroppedCard] = useState<DroppedCard | null>(null);

    // Store the initial pointer position so we can compute current pointer = initialPointer + delta
    const initialPointerRef = useRef({ x: 0, y: 0 });

    const handleDragStart = (event: DragStartEvent) => {
        const data = event.active.data.current as ActiveCardInfo | undefined;
        if (data) {
            setActiveCard({
                id: data.id,
                targetType: data.targetType,
                cardType: data.cardType,
                isAlternateDrag: data.isAlternateDrag,
                isDamaged: data.isDamaged,
                isPriority: data.isPriority,
                extraTraits: data.extraTraits,
                cost: data.cost,
                isUnaffordable: data.isUnaffordable,
                isBlocked: data.isBlocked,
                definition: data.definition,
            });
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
    }, []);

    const handleDragOver = (event: DragOverEvent) => {
        // Check if we're over a valid (not disabled) drop target
        const isValid = !!event.over && !event.over.disabled;
        setOverTargetId(isValid ? String(event.over!.id) : null);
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
        if (event.over?.id && activeCard) {
            if (activeCard.isAlternateDrag) {
                if (onAlternateDrop) {
                    sounds.cardPlayed();
                    onAlternateDrop(String(event.over.id));
                }
            } else {
                // Recalculate allowed using the latest activeCard and drop target type.
                const cardId = activeCard.id;

                const dropData = event.over.data.current;
                if (dropData) {
                    const targetType = dropData.targetType;
                    // Campaign cards can't be discarded ('any'), only played.
                    const allowed = (targetType === activeCard.targetType || (targetType === 'any' && !activeCard.isPriority))
                        && (dropData.canAcceptCard === undefined || dropData.canAcceptCard(activeCard));

                    if (allowed) {
                        if (targetType === 'any') {
                            sounds.cardDiscarded();
                        } else if (activeCard.isDamaged || activeCard.isUnaffordable || activeCard.isBlocked) {
                            // The server will refuse this, so say so straight away.
                            sounds.refused();
                        } else {
                            sounds.cardPlayed();
                        }
                        vibrate(vibrations.cardDropped);

                        onCardDropped(cardId, activeCard.cardType, targetType, String(event.over.id));

                        if (activeCard && dragPosition && targetType !== 'weapon-slot' && !noDropEffect) {
                            setDroppedCardEffect({
                                id: activeCard.id,
                                cardType: activeCard.cardType,
                                definition: activeCard.definition,
                                x: dragPosition.currentX,
                                y: dragPosition.currentY,
                            });

                            // A card the server will refuse is left to return to the hand.
                            const isRefused = targetType !== 'any' && (activeCard.isDamaged || activeCard.isUnaffordable || activeCard.isBlocked);
                            setDroppedCard(isRefused ? null : { id: activeCard.id, cardType: activeCard.cardType });
                        }
                    } else if (targetType === activeCard.targetType) {
                        // The right kind of target, but it won't take this card.
                        sounds.refused();
                    }
                }
            }
        }

        // Blur the currently focused element (which is the dragged element)
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        setOverTargetId(null);
        setIsOverDisabledTarget(false);
        setOverTargetCenter(null);
        setActiveCard(null);
        setDragPosition(null);
    };

    const handleDragCancel = () => {
        // Blur the currently focused element.
        clearFocus();

        setOverTargetId(null);
        setIsOverDisabledTarget(false);
        setOverTargetCenter(null);
        setActiveCard(null);
        setDragPosition(null);
    };

    // You must move the touch 100 pixels to start a drag, so you can see focused cards nicely.
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 100,
            },
        })
    );

    // The provider re-renders on every move of the pointer, which mustn't re-render everything that uses this context.
    const contextValue = useMemo(
        () => ({ activeCard, droppedCard, overTargetId, dragDisplayMode: getDragDisplayMode(activeCard) }),
        [activeCard, droppedCard, overTargetId]
    );

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={clippedPointerWithin}
            measuring={{ droppable: { measure: getClientRect } }}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
        >
            <ActiveCardContext.Provider value={contextValue}>
                {children}
                {activeCard && dragPosition && getDragDisplayMode(activeCard) === 'arrow' && (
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
