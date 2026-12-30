import { IArray, Snapshot } from '@colyseus/react';
import { EnemyTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { GameObjectInfo, RelationshipViewer, ScannedEngineerInfo, ScannedHelmInfo, ScannedHullInfo, ScannedScienceInfo, ScannedSystemOrderInfo, ScannedTacticalInfo, WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { getDisplayRelationship } from 'common-data/features/space/utils/getDisplayRelationship';
import { HorizontalScroll } from 'common-ui/components/HorizontalScroll';
import { getAimedAt } from '../utils/getAimedAt';
import { ScienceTarget } from './ScienceTarget';
import styles from './ScienceTargetList.module.css';

type Props = {
    targets: IArray<GameObjectInfo>;
    scannedShipId: string | null;
    systemOrderByTarget: Partial<Record<string, ScannedSystemOrderInfo>>;
    identifiedVulnerability: EnemyTargetedCardType | null;
    weakPoint?: Snapshot<WeakPointInfo> | null;
    canFindVulnerability?: boolean;
    scannedHelm: Snapshot<ScannedHelmInfo> | null;
    scannedTactical: Snapshot<ScannedTacticalInfo> | null;
    scannedScience: Snapshot<ScannedScienceInfo> | null;
    scannedEngineer: Snapshot<ScannedEngineerInfo> | null;
    /** The hull of the ship being scanned, if any. */
    scannedHull: ScannedHullInfo | null;
    viewer: RelationshipViewer;
    /** What the crew calls each contact, by object id. */
    contactLabels?: Partial<Record<string, string>>;
    closeRevealedSystem: () => void;
};

export const ScienceTargetList = (props: Props) => {
    const { targets, scannedShipId, scannedHelm, scannedTactical, scannedScience, scannedEngineer, scannedHull } = props;

    return (
        <HorizontalScroll
            className={styles.scrollArea}
            contentClassName={styles.content}
            contentRender={<ul />}
            snap={true}
            ariaLabel="Targets"
            itemName="target"
        >
            {targets.map((target, index) => (
                <li className={styles.itemWrapper} key={target.id}>
                    <ScienceTarget
                        id={target.id}
                        name={target.name}
                        contactLabel={props.contactLabels?.[target.id]}
                        appearance={target.appearance}
                        faction={target.faction}
                        relationship={getDisplayRelationship(target, props.viewer)}
                        motion={target.motion}
                        targetNumber={index + 1}
                        totalTargets={targets.length}
                        systemOrder={props.systemOrderByTarget[target.id]?.order ?? null}
                        identifiedVulnerability={target.id === scannedShipId ? props.identifiedVulnerability : null}
                        weakPoint={target.id === scannedShipId ? props.weakPoint : null}
                        canFindVulnerability={props.canFindVulnerability}
                        scannedHelm={target.id === scannedShipId ? scannedHelm : null}
                        scannedTactical={target.id === scannedShipId ? scannedTactical : null}
                        aimedAt={target.id === scannedShipId && scannedTactical
                            ? getAimedAt(scannedTactical.aimedAtId, props.viewer.shipId, [...targets], props.contactLabels)
                            : null}
                        scannedScience={target.id === scannedShipId ? scannedScience : null}
                        scannedEngineer={target.id === scannedShipId ? scannedEngineer : null}
                        scannedHull={scannedHull?.targetId === target.id ? scannedHull : null}
                        closeRevealedSystem={props.closeRevealedSystem}
                    />
                </li>
            ))}
            {targets.length === 0 && <li className={styles.itemWrapper}>No targets available</li>}
        </HorizontalScroll>
    );
};
