import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { DeflectorSlotName, deflectorSlotParts, getDeflectorSlotTargetId } from 'common-data/features/cards/utils/deflectorSlots';
import { Button } from 'common-ui/components/Button';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { default as EjectIcon } from 'common-ui/icons/eject.svg?react';
import { classNames } from 'common-ui/utils/classNames';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ActiveCardInfo } from 'src/features/cardui/components/DragCardProvider';
import styles from './DeflectorSlot.module.css';

type Props = {
    cardType: CardType | null;
    slot: DeflectorSlotName;
    label: string;
    emptyEffectLabel: string;
    /** The part that the scanned system is weak to in this slot, if science has found its vulnerability. */
    need?: string;
    onClose?: () => void;
};

/** The part of the deflector's effect that a card would give it in this slot, if it can go there. */
export function getSlotEffect(slot: DeflectorSlotName, cardType: CardType) {
    const definition = getCardDefinition(cardType);
    return definition.targetType === 'scan' ? definition[deflectorSlotParts[slot]] : undefined;
}

const acceptsCard: Record<DeflectorSlotName, (card: ActiveCardInfo) => boolean> = {
    modifier: card => getSlotEffect('modifier', card.cardType) !== undefined,
    substance: card => getSlotEffect('substance', card.cardType) !== undefined,
    delivery: card => getSlotEffect('delivery', card.cardType) !== undefined,
};

export function DeflectorSlot({ cardType, slot, label, emptyEffectLabel, need, onClose }: Props) {
    const cardDefinition = cardType ? getCardDefinition(cardType) : null;
    const effect = cardType ? getSlotEffect(slot, cardType) : undefined;

    const isMatched = need !== undefined && effect === need;
    const name = `Projector ${label.toLowerCase()}`;

    return (
        <CardDropTarget
            className={classNames(styles.slotRoot, cardDefinition ? styles.slotNotEmpty : undefined)}
            targetType="scan"
            id={getDeflectorSlotTargetId(slot)}
            label={need ? `${name}, ${isMatched ? 'matched' : `needs ${need}`}` : name}
            canAcceptCard={acceptsCard[slot]}
        >
            <span className={styles.slotText}>
                {need
                    ? (
                        <span className={classNames(styles.need, isMatched ? styles.matched : undefined)}>
                            <svg className={styles.needIcon} aria-hidden="true" viewBox="0 0 24 24">
                                <path d={isMatched ? 'm4 13 5 5L20 6' : 'M12 3 2.5 20h19z'} />
                            </svg>
                            {isMatched
                                ? 'Matched'
                                : (
                                    <span>
                                        <span className={styles.needWord}>{'Needs '}</span>
                                        {need}
                                    </span>
                                )}
                        </span>
                    )
                    : <span className={styles.slotLabel}>{label}</span>}
                <span className={styles.slotEffect}>{effect ?? emptyEffectLabel}</span>
                <span className={styles.slotCardName}>
                    {cardDefinition ? `from ${cardDefinition.name}` : 'Default'}
                </span>
            </span>

            {cardDefinition && (
                <Button
                    className={styles.ejectButton}
                    palette="danger"
                    icon={<EjectIcon />}
                    onClick={onClose}
                    ariaLabel={`Eject ${cardDefinition.name} from the projector ${label.toLowerCase()} slot`}
                />
            )}
        </CardDropTarget>
    );
}
