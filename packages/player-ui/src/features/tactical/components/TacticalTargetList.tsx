import { IArray } from '@colyseus/react';
import { GameObjectInfo, RelationshipViewer, ScannedHullInfo, TargetSubTargets } from 'common-data/features/space/types/GameObjectInfo';
import { getDisplayRelationship } from 'common-data/features/space/utils/getDisplayRelationship';
import { HorizontalScroll } from 'common-ui/components/HorizontalScroll';
import { HelmInfluenceState } from '../utils/helmInfluence';
import { getLockAlerts, LocksAgainst } from '../utils/locksAgainst';
import { HelmInfluences } from './HelmInfluences';
import { TacticalTarget } from './TacticalTarget';
import styles from './TacticalTargetList.module.css';

type Props = {
    targets: IArray<GameObjectInfo>;
    /** Which of the targets is in view. */
    shownTargetIndex: number;
    subTargetsByTarget: Partial<Record<string, TargetSubTargets>>;
    /** The hull of the ship science is scanning, if any. */
    scannedHull: ScannedHullInfo | null;
    onVisibleTargetChange: (index: number) => void;
    /** What the crew calls each contact, by object id. */
    contactLabels?: Partial<Record<string, string>>;
    targetAspect?: number;
    viewer: RelationshipViewer;
    /** The id of the ship that Lock is held against. Empty while there's no Lock. */
    lockTargetId: string;
    /** How many levels of Lock are held against that ship. */
    lockLevel: number;
    /** How many levels of Lock each other ship holds against ours, by its id. */
    locksAgainst: LocksAgainst;
    /** What the helm is doing that affects the weapons or power, shown over whichever target it applies to. */
    helmInfluence?: HelmInfluenceState;
};

export const TacticalTargetList = (props: Props) => {
    const { targets, shownTargetIndex, targetAspect, subTargetsByTarget, scannedHull, onVisibleTargetChange, contactLabels, viewer, lockTargetId, lockLevel, locksAgainst, helmInfluence } = props;

    // Handler for HorizontalScroll's onScrollFractionChange
    const handleScrollFractionChange = (fraction: number) => {
        // Clamp fraction to [0, 1]
        const clamped = Math.max(0, Math.min(1, fraction));
        // Compute index (round to nearest). With no targets it's back to the first, as that's what will be shown once there are some.
        const index = Math.round(clamped * Math.max(0, targets.length - 1));
        onVisibleTargetChange(index);
    };

    return (
        <HorizontalScroll
            className={styles.scrollArea}
            contentClassName={styles.content}
            contentRender={<ul />}
            snap={true}
            ariaLabel="Targets"
            itemName="target"
            {...getLockAlerts([...targets], shownTargetIndex, locksAgainst)}
            onScrollFractionChange={handleScrollFractionChange}
        >
            {targets.map((target, index) => (
                <li className={styles.itemWrapper} key={target.id}>
                    <TacticalTarget
                        id={target.id}
                        name={target.name}
                        contactLabel={contactLabels?.[target.id]}
                        appearance={target.appearance}
                        faction={target.faction}
                        relationship={getDisplayRelationship(target, viewer)}
                        motion={target.motion}
                        subTargets={subTargetsByTarget[target.id]?.subTargets}
                        scannedHull={scannedHull?.targetId === target.id ? scannedHull : null}
                        targetNumber={index + 1}
                        targetAspect={targetAspect}
                        totalTargets={targets.length}
                        lockLevel={lockTargetId === target.id ? lockLevel : 0}
                        lockLevelAgainstUs={locksAgainst[target.id]}
                        overlay={helmInfluence && <HelmInfluences {...helmInfluence} currentTargetId={target.id} />}
                    />
                </li>
            ))}
            {targets.length === 0 && <li className={styles.itemWrapper}>No targets available</li>}
        </HorizontalScroll>
    );
};
