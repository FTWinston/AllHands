import { Snapshot } from '@colyseus/react';
import { ScannedTacticalInfo, WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { DiscreteProgress } from 'common-ui/components/DiscreteProgress';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { resolveParameter } from 'common-ui/types/resolveParameters';
import { classNames } from 'common-ui/utils/classNames';
import { ContactLabel } from 'src/components/ContactLabel';
import { mergeModifiers } from 'src/features/tactical/utils/mergeModifiers';
import { AimedAt } from '../utils/getAimedAt';
import { ScanBase } from './ScanBase';
import { ScanCardSlot } from './ScanCardSlot';
import { ScanSection } from './ScanSection';
import styles from './ScanTacticalSystem.module.css';
import type { EnemyTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';

type Props = Snapshot<ScannedTacticalInfo> & {
    name: string;
    /** Whose side the scanned ship is on. */
    relationship: RelationshipType;
    /** What the crew calls the scanned ship, such as "Alpha". */
    contactLabel?: string;
    vulnerability: EnemyTargetedCardType | null;
    weakPoint?: Snapshot<WeakPointInfo> | null;
    /** What the scanned ship's weapons are aimed at. */
    aimedAt: AimedAt;
    canFindVulnerability?: boolean;
    onClose: () => void;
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
        >
            <span className={styles.details}>
                <span className={classNames(styles.modifier, props.modifierCard ? null : styles.noModifier)}>
                    {props.modifierCard ? `+ ${getCardDefinition(props.modifierCard).name}` : 'No modifier'}
                </span>
                <DiscreteProgress
                    className={styles.charge}
                    title="Charge progress"
                    value={charge}
                    maxValue={maxCharge}
                    outlineInactiveBlocks
                />
            </span>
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
            hand={props.hand}
            vulnerability={props.vulnerability}
            weakPoint={props.weakPoint}
            canFindVulnerability={props.canFindVulnerability}
            targetName={props.name}
            targetRelationship={props.relationship}
            targetLabel={props.contactLabel}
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
