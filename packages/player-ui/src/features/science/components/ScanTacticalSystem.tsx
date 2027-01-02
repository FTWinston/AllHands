import { Snapshot } from '@colyseus/react';
import { ScannedTacticalInfo } from 'common-data/features/space/types/GameObjectInfo';
import { DiscreteProgress } from 'common-ui/components/DiscreteProgress';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { resolveParameter } from 'common-ui/types/resolveParameters';
import { ContactLabel } from 'src/components/ContactLabel';
import { mergeModifiers } from 'src/features/tactical/utils/mergeModifiers';
import { AimedAt } from '../utils/getAimedAt';
import { ScanBase, ScanTargetProps } from './ScanBase';
import { ScanCardSlot } from './ScanCardSlot';
import { ScanSection } from './ScanSection';
import styles from './ScanTacticalSystem.module.css';

type Props = Snapshot<ScannedTacticalInfo> & ScanTargetProps & {
    /** What the scanned ship's weapons are aimed at. */
    aimedAt: AimedAt;
};

type SlotDisplayProps = Snapshot<ScannedTacticalInfo>['weaponSlots'][number] & { label: string };

const SlotDisplay = (props: SlotDisplayProps) => {
    const mergedModifiers = props.card
        ? mergeModifiers(props.card.modifiers, props.modifiers)
        : undefined;

    const charge = props.charge ?? 0;
    const parameters = props.card ? getCardDefinition(props.card.type).parameters : null;
    const maxCharge = props.card && parameters ? resolveParameter('totalCharge', parameters, props.card.modifiers, props.modifiers) : 0;

    return (
        <ScanCardSlot
            label={props.label}
            card={props.card}
            emptyText="Empty slot"
            modifiers={mergedModifiers}
            slotted
            end={(
                <DiscreteProgress
                    className={styles.charge}
                    title="Charge progress"
                    value={charge}
                    maxValue={maxCharge}
                    outlineInactiveBlocks
                />
            )}
        >
            {props.modifierCard && <span className={styles.modifier}>{`+ ${getCardDefinition(props.modifierCard).name}`}</span>}
        </ScanCardSlot>
    );
};

const AimedAtDisplay = ({ aimedAt }: { aimedAt: AimedAt }) => {
    if (aimedAt === null) {
        return <span className={styles.notAiming}>No target</span>;
    }

    if (aimedAt === 'ownShip') {
        return <span className={styles.aimedAtUs}>Your ship</span>;
    }

    if (aimedAt === 'unseen') {
        return <span>Not your ship</span>;
    }

    return (
        <span>
            <ContactLabel label={aimedAt.contactLabel} />
            {aimedAt.name}
        </span>
    );
};

export const ScanTacticalSystem = (props: Props) => {
    const slots = props.weaponSlots.map((slot, index) => (
        <SlotDisplay key={index} label={`Weapon ${index + 1}`} {...slot} />
    ));

    return (
        <ScanBase
            system="tactical"
            power={props.power}
            effects={props.effects}
            side={props.side}
            systemIndex={props.systemIndex}
            canFindVulnerability={props.canFindVulnerability}
            name={props.name}
            relationship={props.relationship}
            contactLabel={props.contactLabel}
            targetId={props.targetId}
            onClose={props.onClose}
        >
            <ScanSection label="Target">
                <AimedAtDisplay aimedAt={props.aimedAt} />
            </ScanSection>
            {slots}
        </ScanBase>
    );
};
