import { useDraggable } from '@dnd-kit/core';
import { CardParametersBase } from 'common-data/features/cards/types/CardParameters';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { Button } from 'common-ui/components/Button';
import { CardDisplay } from 'common-ui/features/cards/components/CardDisplay';
import { UICardDefinition } from 'common-ui/features/cards/types/UICardDefinition';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { resolveParameter } from 'common-ui/types/resolveParameters';
import { classNames } from 'common-ui/utils/classNames';
import { FC, KeyboardEvent, MouseEvent, PointerEvent, TouchEvent, useEffect, useRef, useState } from 'react';
import { usePaused } from 'src/hooks/usePaused';
import { ActiveCardInfo, discardTargetId, useActiveCard, useDragDisplayMode, useDroppedCard, useIsHeld, useIsOverValidTarget, useTapToPlay } from './DragCardProvider';
import styles from './DraggableCard.module.css';

type Props = {
    className?: string;
    id: number;
    elementId?: string;
    availablePower: number;
    index: number;
    targetType?: CardTargetType;
    slotted?: boolean;
    /** False if it isn't in a hand, so can only be played. A slotted card never is. */
    discardable?: boolean;
    /** Whether it's no longer in the hand, and is only shown while it moves away. */
    leaving?: boolean;
    highlighted?: boolean;
    /** Why the card can't be played now, for reasons other than its cost (see CardUI's `getCardProblem`). It's then outlined in red, but can still be discarded. */
    problem?: string | null;
    /** For a slotted weapon, why it can't be fired now. Unlike a `problem`, it isn't outlined in red, as weapons spend most of their time this way. */
    firingProblem?: string | null;
    /** For a slotted weapon that has been fired and is still busy, so can't be picked up to fire it again. It can still be zoomed in and read. */
    busy?: boolean;
    /** For a slotted weapon, how much of its damage comes from tactical's power. */
    powerDamage?: number;
    /** What playing it is called, if not that, e.g. for a card that claims a role. */
    playLabel?: string;
    modifiers?: CardParametersBase;
    extraTraits?: Partial<Record<CardTrait, ExtraTraitType>>;
    type: CardType;
    /** For cards that are not card definitions, which have no definition to look up by `type`. These don't list their extra traits. */
    definition?: UICardDefinition;
};

export const DraggableCard: FC<Props> = (props) => {
    const activeCard = useActiveCard();
    const isOverValidTarget = useIsOverValidTarget();

    const definition = props.definition ?? getCardDefinition(props.type);
    const resolvedCost = resolveParameter('cost', definition.parameters, props.modifiers);

    const targetType = props.targetType ?? definition.targetType;

    const hasTrait = (trait: CardTrait) => definition.traits?.includes(trait) || props.extraTraits?.[trait] !== undefined;
    const isDamaged = hasTrait('damaged') || hasTrait('critical');
    const isUnplayable = hasTrait('unplayable');
    const isPriority = hasTrait('priority');
    const isBlocked = !!props.problem;

    const isPaused = usePaused();

    const cardInfo: ActiveCardInfo = { id: props.id, targetType, cardType: props.type, isDamaged, isPriority, extraTraits: props.extraTraits, modifiers: props.modifiers, cost: resolvedCost, isUnaffordable: !props.slotted && props.availablePower < resolvedCost, isBlocked, isNotInHand: props.slotted || props.discardable === false, definition: props.definition };

    // Pressing it is how it's played, so it's described as the button it is, rather than as something to drag.
    const { attributes: { 'aria-describedby': _instructions, 'aria-roledescription': _roleDescription, ...attributes }, listeners, setNodeRef, transform } = useDraggable({
        id: props.elementId ?? props.id.toString(),
        disabled: isUnplayable || isPaused || props.busy,
        data: cardInfo,
    });

    const dragDisplayMode = useDragDisplayMode();
    const isAnyHeld = useIsHeld();
    const isActive = !activeCard?.isAlternateDrag && activeCard?.id === props.id && activeCard.cardType === props.type;
    const isBeingDragged = isActive && !isAnyHeld;
    const isHeld = isActive && isAnyHeld;
    const droppedCard = useDroppedCard();
    const isDropped = droppedCard?.id === props.id && droppedCard.cardType === props.type;
    const canDrop = isBeingDragged && isOverValidTarget;
    const followCursor = isBeingDragged && dragDisplayMode === 'card';

    const [isFocused, setIsFocused] = useState(false);

    const { hold, release, playOn, findTarget } = useTapToPlay();
    const faceRef = useRef<HTMLDivElement>(null);
    const actionsRef = useRef<HTMLDivElement>(null);

    // Put it back if it leaves the hand, e.g. as someone else has discarded it.
    const isHeldRef = useRef(isHeld);
    isHeldRef.current = isHeld;
    useEffect(() => () => {
        if (isHeldRef.current) {
            release(false);
        }
    }, [release]);

    // A card that's aimed at something is picked up first, and the rest are just played.
    const isAimed = targetType !== 'no-target' && targetType !== 'choice';
    const showActions = isFocused && !isActive && !isUnplayable;
    const canPlay = showActions && !isDamaged && (isAimed || findTarget(cardInfo, targetType) !== undefined);
    const canDiscard = showActions && findTarget(cardInfo, 'any', discardTargetId) !== undefined;

    const play = (event: MouseEvent) => {
        if (isAimed) {
            // What had focus is what's returned to if it's put back, but its buttons go away while it's held.
            faceRef.current?.focus();
            hold(cardInfo);
            return;
        }

        const found = findTarget(cardInfo, targetType);
        if (found) {
            playOn(cardInfo, ...found, event.currentTarget);
        }
    };

    const discard = (event: MouseEvent) => {
        const found = findTarget(cardInfo, 'any', discardTargetId);
        if (found) {
            playOn(cardInfo, ...found, event.currentTarget);
        }
    };

    const focusActions = () => actionsRef.current?.querySelector('button')?.focus();
    const playLabel = props.playLabel ?? (props.slotted ? 'Fire' : 'Play');
    const problem = cardInfo.isUnaffordable ? 'Not enough power' : props.problem ?? props.firingProblem;
    // Playing a card from a hand is still offered, as the server may know better by the time it's played, but a weapon that can't fire has nothing to offer.
    const isPlayDisabled = isPaused || (props.slotted && !!problem);

    // A finger that slips a little is too far for the browser to count as a tap, but not far enough to drag the card, so any press that isn't a drag zooms it in.
    const wasPressed = useRef(false);
    const notePress = (event: PointerEvent) => {
        wasPressed.current = event.pointerType === 'touch' && activeCard === null;
    };
    const endPress = (event: TouchEvent) => {
        if (wasPressed.current) {
            wasPressed.current = false;
            // The card moves as it zooms in, so the click that follows a tap could otherwise land on something else.
            event.preventDefault();
            faceRef.current?.focus();
        }
    };

    return (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Only listens to the keyboard on behalf of the card and buttons in it.
        <div
            ref={setNodeRef}
            // A keyboard mustn't get to it when it's about to go.
            inert={props.leaving}
            // Its trait descriptions can have it move over, to make room for them (see `placeTraits`), along with its buttons.
            data-moves-aside=""
            className={classNames(
                styles.card,
                isBeingDragged || isDropped ? styles.dragging : null,
                followCursor ? styles.followCursor : null,
                styles[`card--${targetType}`],
                isHeld ? styles.held : null,
                canDrop ? styles.canDrop : null,
                props.className
            )}
            style={{
                '--index': props.index,
                ...(followCursor && transform ? {
                    transform: `translate(${transform.x}px, ${transform.y}px)`,
                    transition: 'none',
                } : {}),
            }}
            onFocus={() => setIsFocused(true)}
            // Focus moving to its buttons doesn't count as leaving it.
            onBlur={event => setIsFocused(event.currentTarget.contains(event.relatedTarget))}
            onKeyDown={(event) => {
                // Zooms it back out, whether it or one of its buttons has focus.
                if (event.key === 'Escape' && document.activeElement instanceof HTMLElement) {
                    document.activeElement.blur();
                }
            }}
        >
            {/* Pressing a card zooms it in, which focusing it does, so a keyboard or screen reader goes on to its buttons. */}
            {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- dnd-kit's attributes make it a button that can be focused. */}
            <div
                ref={faceRef}
                data-card={props.type}
                // It may be about to leave the hand, so the arrow keys skip it. It might not be, though, e.g. if it's a weapon that was fired.
                data-just-played={isDropped || undefined}
                className={styles.face}
                {...listeners}
                {...attributes}
                onPointerUp={notePress}
                onTouchEnd={endPress}
                onClick={(event) => {
                    if (isAnyHeld) {
                        release(false);
                    } else if (event.detail === 0) {
                        focusActions();
                    }
                }}
                onKeyDown={(event: KeyboardEvent) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        focusActions();
                    }
                }}
            >
                <CardDisplay
                    {...definition}
                    slotted={props.slotted}
                    disabled={isUnplayable}
                    blocked={isBlocked}
                    highlighted={props.highlighted}
                    sufficientPower={props.slotted ? undefined : props.availablePower >= resolvedCost}
                    modifiers={props.modifiers}
                    extraTraits={props.extraTraits}
                    listExtraTraits={props.definition === undefined}
                    showTraitDescriptions={isFocused && !isActive}
                    problem={canPlay ? problem : null}
                    powerDamage={props.powerDamage}
                />
            </div>

            {(canPlay || canDiscard) && (
                // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Keeps the card focused, and so zoomed in, while a button is pressed.
                <div ref={actionsRef} className={styles.actions} onMouseDown={event => event.preventDefault()}>
                    {/* Pausing the game doesn't take focus from them, so a keyboard needn't find its way back. */}
                    {canPlay && (
                        <Button palette="good" disabled={isPlayDisabled} focusableWhenDisabled onClick={play} aria-label={`${playLabel} ${definition.name}${problem ? `, ${problem.toLowerCase()}` : ''}`}>
                            {playLabel}
                        </Button>
                    )}
                    {canDiscard && (
                        <Button palette="grey" disabled={isPaused} focusableWhenDisabled onClick={discard} aria-label={`Discard ${definition.name}`}>
                            Discard
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
};
