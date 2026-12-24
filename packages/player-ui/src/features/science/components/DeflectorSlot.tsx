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
    onClose?: () => void;
};

/** The part of the deflector's effect that a card would give it in this slot, if it can go there. */
function getSlotEffect(slot: DeflectorSlotName, cardType: CardType) {
    const definition = getCardDefinition(cardType);
    return definition.targetType === 'scan' ? definition[deflectorSlotParts[slot]] : undefined;
}

const acceptsCard: Record<DeflectorSlotName, (card: ActiveCardInfo) => boolean> = {
    modifier: card => getSlotEffect('modifier', card.cardType) !== undefined,
    substance: card => getSlotEffect('substance', card.cardType) !== undefined,
    delivery: card => getSlotEffect('delivery', card.cardType) !== undefined,
};

export function DeflectorSlot({ cardType, slot, label, emptyEffectLabel, onClose }: Props) {
    const cardDefinition = cardType ? getCardDefinition(cardType) : null;
    const effect = cardType ? getSlotEffect(slot, cardType) : undefined;

    return (
        <CardDropTarget
            className={classNames(styles.slotRoot, cardDefinition ? styles.slotNotEmpty : undefined)}
            targetType="scan"
            id={getDeflectorSlotTargetId(slot)}
            label={`Deflector ${label.toLowerCase()}`}
            canAcceptCard={acceptsCard[slot]}
        >
            <span className={styles.slotText}>
                <span className={styles.slotLabel}>{label}</span>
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
                    ariaLabel={`Eject ${cardDefinition.name} from the deflector ${label.toLowerCase()} slot`}
                />
            )}
        </CardDropTarget>
    );
}
