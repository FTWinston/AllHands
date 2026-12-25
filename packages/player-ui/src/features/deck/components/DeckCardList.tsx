import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { Button } from 'common-ui/components/Button';
import { ConfirmDialog } from 'common-ui/components/ConfirmDialog';
import { Card } from 'common-ui/features/cards/components/Card';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { default as AntimatterIcon } from 'common-ui/icons/antimatter.svg?react';
import { classNames } from 'common-ui/utils/classNames';
import { FC, useEffect, useRef, useState } from 'react';
import cardGridStyles from 'src/features/cardui/components/CardGrid.module.css';
import { ChoiceBar } from 'src/features/cardui/components/ChoiceBar';
import { GridCard } from 'src/features/cardui/components/GridCard';
import { dragAccessibility } from 'src/features/cardui/utils/dragAccessibility';
import { usePaused } from 'src/hooks/usePaused';
import { cardIdAttribute, useCardShiftAnimation } from '../hooks/useCardShiftAnimation';
import styles from './DeckCardList.module.css';
import type { Snapshot } from '@colyseus/react';

/** Lets one of the cards be chosen, with a button on each that can be. The rest are faded. */
export type CardChoice = {
    /** The text of the button. */
    label: string;
    canChoose: (card: Snapshot<CardInstance>, index: number) => boolean;
    onChoose: (cardId: number) => void;
};

type Props = {
    /** In draw order. */
    cards: Snapshot<CardInstance[]>;
    /** When provided, cards can be moved to a new position, by dragging them or with a button on each. */
    onMoveCard?: (cardId: number, toIndex: number) => void;
    /** When provided, each card has a button to sell it for `sellPrice`, once confirmed. */
    onSellCard?: (cardId: number) => void;
    sellPrice?: number;
    /** Selling is disabled while this is set. */
    sellDisabled?: boolean;
    /** When provided, this is for choosing one of the cards. */
    choice?: CardChoice;
    /** Whether to number each card by its position. Defaults to true. */
    showPositions?: boolean;
    /** Whether to mark cards that have extra traits, beyond those of their card type. */
    highlightExtraTraits?: boolean;
    /** Whether to animate cards moving when the list changes, e.g. as cards are drawn. Don't use this with `onMoveCard`, whose drag and drop shows moves itself. */
    animateShifts?: boolean;
    /** Defaults to "Deck". */
    ariaLabel?: string;
};

type PendingMove = {
    source: Snapshot<CardInstance[]>;
    order: Snapshot<CardInstance>[];
};

/** Dropping a card on a slot inserts it before the card at that index, or at the end of the deck for the slot after the last card. */
const slotPrefix = 'slot-';

// These are kept out of the component, as dnd-kit re-renders every card when it's given different options.
const mouseSensorOptions = { activationConstraint: { distance: 5 } };
/** A long press starts a drag on touch screens, so the list can still be scrolled. */
const touchSensorOptions = { activationConstraint: { delay: 200, tolerance: 8 } };

/** A crew member's deck cards in a grid, each with its position, optionally allowing cards to be re-ordered and sold. Cards zoom to full size when hovered or focused. */
export const DeckCardList: FC<Props> = (props) => {
    const { cards, onMoveCard, onSellCard } = props;
    const isPaused = usePaused();
    const canMove = !!onMoveCard && !isPaused;

    // Show a move straight away, until the server's updated deck arrives.
    const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
    const displayedCards = pendingMove?.source === cards ? pendingMove.order : cards;

    const [draggingCard, setDraggingCard] = useState<Snapshot<CardInstance> | null>(null);

    // A card picked up with its Move button, for its new place to be pressed next.
    const [movingCardId, setMovingCardId] = useState<number | null>(null);
    const movingCard = canMove ? displayedCards.find(card => card.id === movingCardId) ?? null : null;

    const activeCard = draggingCard ?? movingCard;
    const activeIndex = activeCard ? displayedCards.indexOf(activeCard) : -1;

    // Kept once the confirmation closes, so its prompt doesn't change as it fades out.
    const [sellingCard, setSellingCard] = useState<Snapshot<CardInstance> | null>(null);
    const [isConfirmingSell, setConfirmingSell] = useState(false);

    const listRef = useRef<HTMLOListElement>(null);
    useCardShiftAnimation(listRef, displayedCards.map(card => card.id), props.animateShifts ?? false);

    const sensors = useSensors(
        useSensor(MouseSensor, mouseSensorOptions),
        useSensor(TouchSensor, touchSensorOptions)
    );

    const handleDragStart = (event: DragStartEvent) => {
        setMovingCardId(null);
        setDraggingCard(displayedCards.find(card => card.id === event.active.id) ?? null);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        setDraggingCard(null);

        const cardId = event.active.id as number;
        const overId = event.over?.id;
        if (typeof overId !== 'string' || !overId.startsWith(slotPrefix)) {
            return;
        }

        moveToSlot(cardId, Number(overId.substring(slotPrefix.length)));
    };

    const moveToSlot = (cardId: number, slotIndex: number) => {
        const fromIndex = displayedCards.findIndex(card => card.id === cardId);

        // Taking the card out first moves every later card back one.
        const toIndex = slotIndex > fromIndex ? slotIndex - 1 : slotIndex;
        if (fromIndex === -1 || fromIndex === toIndex) {
            return;
        }

        const order = [...displayedCards];
        const [card] = order.splice(fromIndex, 1);
        order.splice(toIndex, 0, card);
        setPendingMove({ source: cards, order });

        onMoveCard?.(cardId, toIndex);
    };

    /** Focuses a card, or just its place in the list, which doesn't zoom it in. */
    const focusCard = (cardId: number, justItsPlace = false) => {
        const card = listRef.current?.querySelector<HTMLElement>(`[${cardIdAttribute}="${cardId}"]`);
        (justItsPlace ? card?.closest('li') : card)?.focus();
    };

    /** Set once a card has been moved with its button, or put back, until it has been focused where it now is. */
    const refocus = useRef<{ cardId: number; justItsPlace: boolean } | null>(null);
    useEffect(() => {
        if (movingCardId === null && refocus.current) {
            focusCard(refocus.current.cardId, refocus.current.justItsPlace);
            refocus.current = null;
        }
    }, [movingCardId]);

    const chooseSlot = (slotIndex: number) => {
        if (movingCard) {
            refocus.current = { cardId: movingCard.id, justItsPlace: true };
            moveToSlot(movingCard.id, slotIndex);
            setMovingCardId(null);
        }
    };

    const cancelMove = () => {
        if (movingCard) {
            refocus.current = { cardId: movingCard.id, justItsPlace: false };
        }
        setMovingCardId(null);
    };
    const cancelMoveRef = useRef(cancelMove);
    cancelMoveRef.current = cancelMove;

    // Escape puts the card back, before it can close the dialog that the deck is in.
    const isMoving = movingCard !== null;
    useEffect(() => {
        if (!isMoving) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                cancelMoveRef.current();
            }
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [isMoving]);

    return (
        <DndContext
            sensors={sensors}
            accessibility={dragAccessibility}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setDraggingCard(null)}
        >
            {/* Before the cards, so that they're what a keyboard gets to next. */}
            {movingCard && (
                <ChoiceBar
                    name={getCardDefinition(movingCard.type).name}
                    prompt="Choose the card to put it before"
                    onCancel={cancelMove}
                />
            )}

            <div className={classNames(cardGridStyles.scale, movingCard ? styles.moving : null)}>
                <ol ref={listRef} className={classNames(cardGridStyles.grid, activeCard ? cardGridStyles.noZoom : null)} aria-label={props.ariaLabel ?? 'Deck'}>
                    {displayedCards.map((card, index) => (
                        <DeckCardItem
                            key={card.id}
                            card={card}
                            index={index}
                            showPosition={props.showPositions ?? true}
                            highlightExtraTraits={props.highlightExtraTraits ?? false}
                            canMove={canMove}
                            // Putting a card either side of where it is would leave it there.
                            isMoveTarget={activeIndex !== -1 && index !== activeIndex && index !== activeIndex + 1}
                            isMoving={card === movingCard}
                            onStartMove={() => setMovingCardId(card.id)}
                            onChooseSlot={movingCard ? chooseSlot : undefined}
                            onSell={onSellCard
                                ? () => {
                                    setSellingCard(card);
                                    setConfirmingSell(true);
                                }
                                : undefined}
                            sellPrice={props.sellPrice}
                            sellDisabled={props.sellDisabled || isPaused}
                            choice={props.choice}
                        />
                    ))}

                    {activeCard && (
                        <DeckEndSlot
                            index={displayedCards.length}
                            isMoveTarget={activeIndex !== displayedCards.length - 1}
                            onChooseSlot={movingCard ? chooseSlot : undefined}
                        />
                    )}
                </ol>

                <DragOverlay>
                    {draggingCard && (
                        <Card
                            type={draggingCard.type}
                            modifiers={draggingCard.modifiers}
                            extraTraits={draggingCard.extraTraits}
                            className={styles.draggingCard}
                        />
                    )}
                </DragOverlay>
            </div>

            {onSellCard && sellingCard && (
                <ConfirmDialog
                    title="Sell card"
                    prompt={`Sell ${getCardDefinition(sellingCard.type).name} for ${props.sellPrice} antimatter? It will be removed from your deck.`}
                    confirmLabel="Sell"
                    isOpen={isConfirmingSell}
                    setOpen={setConfirmingSell}
                    confirm={() => onSellCard(sellingCard.id)}
                />
            )}
        </DndContext>
    );
};

type ItemProps = {
    card: Snapshot<CardInstance>;
    index: number;
    showPosition: boolean;
    highlightExtraTraits: boolean;
    canMove: boolean;
    /** Whether putting the card that's been picked up before this one would move it. */
    isMoveTarget: boolean;
    /** Whether this is the card that's been picked up with its Move button. */
    isMoving: boolean;
    onStartMove: () => void;
    /** Set while a card has been picked up with its Move button. */
    onChooseSlot?: (index: number) => void;
    onSell?: () => void;
    sellPrice?: number;
    sellDisabled?: boolean;
    choice?: CardChoice;
};

const DeckCardItem: FC<ItemProps> = ({ card, index, showPosition, highlightExtraTraits, canMove, isMoveTarget, isMoving, onStartMove, onChooseSlot, onSell, sellPrice, sellDisabled, choice }) => {
    const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `${slotPrefix}${index}`, disabled: !canMove });
    const { setNodeRef: setDragRef, listeners, isDragging } = useDraggable({ id: card.id, disabled: !canMove });

    const canChoose = choice?.canChoose(card, index) === true;

    const { name } = getCardDefinition(card.type);

    const hasExtraTraits = highlightExtraTraits && Object.keys(card.extraTraits ?? {}).length > 0;

    return (
        <li
            ref={setDropRef}
            // Focused once its card has been moved here.
            tabIndex={-1}
            aria-label={showPosition ? `#${index + 1}, ${name}` : name}
            className={classNames(cardGridStyles.item, isOver && isMoveTarget ? styles.dropTarget : null)}
        >
            {showPosition && (
                <div className={styles.position}>
                    #
                    {index + 1}
                </div>
            )}

            {/* Its buttons only show once it's focused, as they would otherwise be covered by the zoomed-in card. */}
            <GridCard
                ref={setDragRef}
                card={card}
                className={classNames(canMove ? styles.movable : null, isDragging ? styles.dragging : null, isMoving ? styles.pickedUp : null, hasExtraTraits ? styles.extraTraits : null)}
                hideTraitDescriptions={isDragging}
                disabled={choice && !canChoose}
                {...{ [cardIdAttribute]: card.id }}
                // Its place is what's chosen while another card is being moved, rather than the card.
                tabIndex={onChooseSlot ? -1 : 0}
                action={canMove || onSell
                    ? (
                        <>
                            {canMove && <Button palette="primary" onClick={onStartMove} aria-label={`Move ${name}`}>Move</Button>}
                            {onSell && (
                                <Button
                                    palette="danger"
                                    disabled={sellDisabled}
                                    onClick={onSell}
                                    aria-label={`Sell ${sellPrice}: gain ${sellPrice} antimatter`}
                                    endIcon={<AntimatterIcon />}
                                >
                                    {`Sell ${sellPrice}`}
                                </Button>
                            )}
                        </>
                    )
                    : choice && canChoose
                        ? <Button palette="good" onClick={() => choice.onChoose(card.id)}>{choice.label}</Button>
                        : undefined}
                {...(canMove ? listeners : undefined)}
            />

            {onChooseSlot && isMoveTarget && (
                <button type="button" className={styles.slotButton} aria-label={`Before #${index + 1}, ${name}`} onClick={() => onChooseSlot(index)} />
            )}
        </li>
    );
};

type EndSlotProps = {
    index: number;
    isMoveTarget: boolean;
    onChooseSlot?: (index: number) => void;
};

/** Shown while moving a card, after the last card, to move a card to the end of the deck. */
const DeckEndSlot: FC<EndSlotProps> = ({ index, isMoveTarget, onChooseSlot }) => {
    const { setNodeRef, isOver } = useDroppable({ id: `${slotPrefix}${index}`, disabled: !isMoveTarget });

    return (
        <li ref={setNodeRef} className={classNames(cardGridStyles.item, styles.endSlot, isOver ? styles.dropTarget : null)}>
            <div className={styles.endSlotLabel}>Bottom of deck</div>
            {onChooseSlot && isMoveTarget && (
                <button type="button" className={styles.slotButton} aria-label="Bottom of deck" onClick={() => onChooseSlot(index)} />
            )}
        </li>
    );
};
