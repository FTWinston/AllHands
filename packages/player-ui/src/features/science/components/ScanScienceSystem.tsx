import { Snapshot } from '@colyseus/react';
import { ScannedScienceInfo } from 'common-data/features/space/types/GameObjectInfo';
import { ScanBase, ScanTargetProps } from './ScanBase';
import { ScanCardSlot } from './ScanCardSlot';
import styles from './ScanScienceSystem.module.css';
import { ScanSection } from './ScanSection';

type Props = Snapshot<ScannedScienceInfo> & ScanTargetProps;

export const ScanScienceSystem = (props: Props) => {
    return (
        <ScanBase
            system="science"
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
            <ScanSection label="Scanning">
                {props.scanSystem
                    ? (
                        <span className={styles.scanningUs}>
                            Your
                            {' '}
                            <span className={styles.systemName}>{props.scanSystem}</span>
                        </span>
                    )
                    : <span className={styles.notScanning}>Not your ship</span>}
            </ScanSection>

            <ScanCardSlot label="Projector" card={props.deflectorCard} emptyText="No projector" />
        </ScanBase>
    );
};
