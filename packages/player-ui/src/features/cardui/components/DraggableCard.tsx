import { useDraggable } from '@dnd-kit/core';
import { CardParametersBase } from 'common-data/features/cards/types/CardParameters';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { CardDisplay } from 'common-ui/features/cards/components/CardDisplay';
import { UICardDefinition } from 'common-ui/features/cards/types/UICardDefinition';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { resolveParameter } from 'common-ui/types/resolveParameters';
import { Button } from 'common-ui/components/Button';
import { classNames } from 'common-ui/utils/classNames';
import { FC, KeyboardEvent, MouseEvent, useEffect, useRef, useState } from 'react';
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
    highlighted?: boolean;
    /** False if the card can't be played now, for reasons other than its cost (see CardUI's `isCardPlayable`). It's outlined in red, but can still be discarded. */
    playable?: boolean;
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
    const isBlocked = props.playable === false;

    const isPaused = usePaused();

    const cardInfo: ActiveCardInfo = { id: props.id, targetType, cardType: props.type, isDamaged, isPriority, extraTraits: props.extraTraits, cost: resolvedCost, isUnaffordable: !props.slotted && props.availablePower < resolvedCost, isBlocked, isNotInHand: props.slotted || props.discardable === false, definition: props.definition };

    const { attributes: { 'aria-describedby': _instructions, ...attributes }, listeners, setNodeRef, transform } = useDraggable({
        id: props.elementId ?? props.id.toString(),
        disabled: isUnplayable || isPaused,
        data: cardInfo,
    });

    const dragDisplayMode = useDragDisplayMode();
    const isAnyHeld = useIsHeld();
    const isActive = activeCard?.id === props.id && activeCard.cardType === props.type;
    const isBeingDragged = isActive && !isAnyHeld;
    const isHeld = isActive && isAnyHeld;
    const droppedCard = useDroppedCard();
    const isDropped = droppedCard?.id === props.id && droppedCard.cardType === props.type;
    const canDrop = isBeingDragged && isOverValidTarget;
    const followCursor = isBeingDragged && dragDisplayMode === 'card';

    const [isFocused, setIsFocused] = useState(false);

    const { hold, release, playOn, findTarget } = useTapToPlay();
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
    const playLabel = props.slotted ? 'Fire' : 'Play';
    const problem = cardInfo.isUnaffordable ? ', not enough power' : isBlocked ? ', can\'t be played now' : '';

    return (
        <div
            ref={setNodeRef}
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
                // @ts-expect-error CSS custom property
                '--index': props.index,
                ...(followCursor && transform ? {
                    transform: `translate(${transform.x}px, ${transform.y}px)`,
                    transition: 'none',
                } : {}),
            }}
            onFocus={() => setIsFocused(true)}
            // Focus moving to its buttons doesn't count as leaving it.
            onBlur={event => setIsFocused(event.currentTarget.contains(event.relatedTarget))}
        >
            {/* Pressing a card zooms it in, which focusing it does, so a keyboard or screen reader goes on to its buttons. */}
            {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- dnd-kit's attributes make it a button that can be focused. */}
            <div
                className={styles.face}
                {...listeners}
                {...attributes}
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
                />
            </div>

            {(canPlay || canDiscard) && (
                // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Keeps the card focused, and so zoomed in, while a button is pressed.
                <div ref={actionsRef} className={styles.actions} onMouseDown={event => event.preventDefault()}>
                    {canPlay && (
                        <Button palette="good" disabled={isPaused} onClick={play} aria-label={`${playLabel} ${definition.name}${problem}`}>
                            {playLabel}
                        </Button>
                    )}
                    {canDiscard && (
                        <Button palette="grey" disabled={isPaused} onClick={discard} aria-label={`Discard ${definition.name}`}>
                            Discard
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
};
