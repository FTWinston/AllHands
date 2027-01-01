import { Snapshot } from '@colyseus/react';
import { EnemyTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { ScannedHelmInfo, WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import crewStyles from 'common-ui/CrewColors.module.css';
import { classNames } from 'common-ui/utils/classNames';
import { ScanBase } from './ScanBase';
import { ScanCardSlot } from './ScanCardSlot';
import styles from './ScanHelmSystem.module.css';
import { ScanSection } from './ScanSection';

type Props = Snapshot<ScannedHelmInfo> & {
    name: string;
    /** Whose side the scanned ship is on. */
    relationship: RelationshipType;
    /** What the crew calls the scanned ship, such as "Alpha". */
    contactLabel?: string;
    vulnerability: EnemyTargetedCardType | null;
    weakPoint?: Snapshot<WeakPointInfo> | null;
    canFindVulnerability?: boolean;
    onClose: () => void;
};

export const ScanHelmSystem = (props: Props) => {
    const progress = props.maneuverProgress
        ? (
            <span className={classNames(styles.maneuverProgress, crewStyles.helm)}>
                <RadialProgress progress={props.maneuverProgress} title="Maneuver progress" backgroundColor="var(--panel)" />
            </span>
        )
        : undefined;

    return (
        <ScanBase
            system="helm"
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
            <ScanCardSlot
                label="Maneuver"
                card={props.activeManeuver}
                emptyText="No maneuver"
                end={progress}
            />

            <ScanSection label="Evasion">
                {props.evasionChance}
                %
            </ScanSection>
        </ScanBase>
    );
};
