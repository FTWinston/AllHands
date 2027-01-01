import { Snapshot } from '@colyseus/react';
import { EnemyTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { ScannedScienceInfo, WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { resolveParameter } from 'common-ui/types/resolveParameters';
import { default as PowerIcon } from 'src/features/header/assets/power.svg?react';
import { ScanBase } from './ScanBase';
import { ScanCardSlot } from './ScanCardSlot';
import styles from './ScanScienceSystem.module.css';
import { ScanSection } from './ScanSection';

type Props = Snapshot<ScannedScienceInfo> & {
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

export const ScanScienceSystem = (props: Props) => {
    const { deflectorCard } = props;

    const deflectorCost = deflectorCard
        ? resolveParameter('cost', getCardDefinition(deflectorCard.type).parameters, deflectorCard.modifiers)
        : 0;

    return (
        <ScanBase
            system="science"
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
            <ScanSection label="Sensors">
                {props.scanSystem
                    ? (
                        <span>
                            Scanning your
                            {' '}
                            <span className={styles.systemName}>{props.scanSystem}</span>
                        </span>
                    )
                    : <span className={styles.notScanning}>Not scanning your ship</span>}
            </ScanSection>

            <ScanCardSlot
                label="Deflector"
                card={deflectorCard}
                emptyText="No deflector"
                end={(
                    <span className={styles.cost} role="img" aria-label={`Costs ${deflectorCost} power`} title="Power cost">
                        <PowerIcon className={styles.costIcon} aria-hidden={true} />
                        {deflectorCost}
                    </span>
                )}
            />
        </ScanBase>
    );
};
