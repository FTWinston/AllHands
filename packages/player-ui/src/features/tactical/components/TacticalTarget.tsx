import { IArray } from '@colyseus/react';
import { GameObjectInfo, ScannedHullInfo, SubTargetInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import colorPalettes from 'common-ui/ColorPalette.module.css';
import { classNames } from 'common-ui/utils/classNames';
import { ReactNode } from 'react';
import { ContactLabel } from 'src/components/ContactLabel';
import { RelationshipLabel } from 'src/components/RelationshipLabel';
import { TargetReadout } from 'src/components/TargetReadout';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ActiveCardInfo } from 'src/features/cardui/components/DragCardProvider';
import { ScannedShieldReadout } from 'src/features/shields/components/ScannedShieldReadout';
import { ShieldedObjectIcon } from 'src/features/shields/components/ShieldedObjectIcon';
import { getShieldPercentage } from 'src/features/shields/utils/getShieldPercentage';
import { describeTarget } from 'src/utils/describeTarget';
import { needsLockedShip } from '../utils/getTacticalCardProblem';
import { getLockPips, maxLockLevel } from '../utils/lockPips';
import { SubTargetList } from './SubTargetList';
import styles from './TacticalTarget.module.css';

type Props = GameObjectInfo & {
    relationship: RelationshipType;
    /** What the crew calls this contact, such as "Alpha": shown beside the name, which other contacts may share. */
    contactLabel?: string;
    targetNumber: number;
    totalTargets: number;
    subTargets?: IArray<SubTargetInfo> | null;
    targetAspect?: number;
    /** This target's hull, if science is scanning it. */
    scannedHull?: ScannedHullInfo | null;
    /** How much Lock is held against this target. Zero for every target but the locked one. */
    lockLevel?: number;
    /** How much Lock this target holds against our ship. */
    lockLevelAgainstUs?: number;
    /** Laid over the top of the ship's drawing, such as what the helm is doing that affects this target. */
    overlay?: ReactNode;
};

/** What a ship takes while there's no Lock on it: anything but the cards that need some. */
const takesWithoutLock = (card: ActiveCardInfo) => !needsLockedShip(card.cardType);

export const TacticalTarget = (props: Props) => {
    const fullName = `${props.contactLabel ?? ''} ${props.name}`.trim();

    return (
        <div
            className={classNames(
                styles.target,
                colorPalettes.primary,
                props.subTargets && props.subTargets.length > 0 ? styles.hasVulnerabilities : styles.noVulnerabilities,
                props.lockLevel !== undefined && props.lockLevel > 0 ? styles.locked : undefined,
                props.lockLevelAgainstUs ? styles.lockedOnUs : undefined
            )}
        >
            <CardDropTarget
                targetType="enemy"
                id={props.id}
                label={describeTarget(props.name, props.contactLabel, props.relationship)}
                canAcceptCard={props.lockLevel ? undefined : takesWithoutLock}
                className={styles.dropTargetOverlay}
                droppingClassName={styles.dropping}
                couldDropClassName={styles.couldDrop}
            />

            <div className={styles.name}>
                <RelationshipLabel relationship={props.relationship} />
                <h2 className={styles.nameText}>
                    <ContactLabel label={props.contactLabel} />
                    {props.name}
                </h2>
            </div>

            <div className={styles.count}>
                {props.targetNumber}
                {' / '}
                {props.totalTargets}
            </div>

            <div className={styles.shipArea}>
                <ShieldedObjectIcon
                    appearance={props.appearance}
                    shield={getShieldPercentage(props.scannedHull)}
                    className={styles.image}
                />
            </div>

            {props.overlay && <div className={styles.overlay}>{props.overlay}</div>}

            {props.lockLevel !== undefined && props.lockLevel > 0 && (
                <TargetReadout label="Lock" side="start" className={styles.lockReadout}>
                    <span role="img" aria-label={`${props.lockLevel} of ${maxLockLevel}`}>{getLockPips(props.lockLevel)}</span>
                </TargetReadout>
            )}

            {!!props.lockLevelAgainstUs && (
                <TargetReadout label="Locked on you" side="end" className={styles.lockedOnUsReadout}>
                    <span role="img" aria-label={`${props.lockLevelAgainstUs} of ${maxLockLevel}`}>{getLockPips(props.lockLevelAgainstUs)}</span>
                </TargetReadout>
            )}

            {props.scannedHull && (
                <>
                    <ScannedShieldReadout scannedHull={props.scannedHull} className={styles.shieldReadout} />
                    <TargetReadout label="Hull" side="end" className={styles.hullReadout}>
                        {props.scannedHull.health}
                        {' / '}
                        {props.scannedHull.maxHealth}
                    </TargetReadout>
                </>
            )}

            <SubTargetList
                className={styles.vulnerabilities}
                subTargets={props.subTargets ?? []}
                targetId={props.id}
                targetName={fullName}
                targetAspect={props.targetAspect}
            />
        </div>
    );
};
