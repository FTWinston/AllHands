import { IArray, Snapshot } from '@colyseus/react';
import { EnemyTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { ShipSystem, shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { GameObjectInfo, ObjectId, ScannedEngineerInfo, ScannedHelmInfo, ScannedHullInfo, ScannedScienceInfo, ScannedTacticalInfo, WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import colorPalettes from 'common-ui/ColorPalette.module.css';
import crewStyles from 'common-ui/CrewColors.module.css';
import { SystemIcon } from 'common-ui/icons/systems';
import { classNames } from 'common-ui/utils/classNames';
import { ContactLabel } from 'src/components/ContactLabel';
import { RelationshipLabel } from 'src/components/RelationshipLabel';
import { TargetReadout } from 'src/components/TargetReadout';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ScannedShieldReadout } from 'src/features/shields/components/ScannedShieldReadout';
import { ShieldedObjectIcon } from 'src/features/shields/components/ShieldedObjectIcon';
import { getShieldPercentage } from 'src/features/shields/utils/getShieldPercentage';
import { describeTarget } from 'src/utils/describeTarget';
import { AimedAt } from '../utils/getAimedAt';
import { ScanEngineerSystem } from './ScanEngineerSystem';
import { ScanHelmSystem } from './ScanHelmSystem';
import { ScanScienceSystem } from './ScanScienceSystem';
import { ScanTacticalSystem } from './ScanTacticalSystem';
import styles from './ScienceTarget.module.css';

type Props = GameObjectInfo & {
    relationship: RelationshipType;
    /** What the crew calls this contact, such as "Alpha": shown beside the name, which other contacts may share. */
    contactLabel?: string;
    targetNumber: number;
    totalTargets: number;
    systemOrder: IArray<number> | null;
    identifiedVulnerability: EnemyTargetedCardType | null;
    weakPoint?: Snapshot<WeakPointInfo> | null;
    canFindVulnerability?: boolean;
    scannedHelm: Snapshot<ScannedHelmInfo> | null;
    scannedTactical: Snapshot<ScannedTacticalInfo> | null;
    /** What this target's weapons are aimed at, if science is scanning its tactical. */
    aimedAt?: AimedAt;
    scannedScience: Snapshot<ScannedScienceInfo> | null;
    scannedEngineer: Snapshot<ScannedEngineerInfo> | null;
    /** This target's hull, if science is scanning it. */
    scannedHull: ScannedHullInfo | null;
    closeRevealedSystem: () => void;
};

type SystemSelectorProps = {
    targetId: ObjectId;
    targetName: string;
    systemIndex: number;
    system?: ShipSystem;
};

const SelectableSystem = (props: SystemSelectorProps) => {
    const id = `target/${props.targetId}/${props.systemIndex}`;

    const content = props.system ? (
        <>
            <SystemIcon className={styles.systemIcon} system={props.system} />
            <span className={styles.systemName}>{props.system}</span>
        </>
    )
        : (
            <>
                <span className={styles.unknownSystem}>?</span>
                <span className={styles.unknownLabel}>Unknown</span>
                <span className={styles.dropLabel}>Scan this</span>
            </>
        );

    return (
        <CardDropTarget
            targetType="scan"
            id={id}
            label={`${props.system ?? `Unknown system ${props.systemIndex + 1}`}, on ${props.targetName}`}
            className={classNames(styles.selectableSystem, props.system ? crewStyles[props.system] : styles.unknown)}
            couldDropClassName={styles.selectableSystemCouldDrop}
            droppingClassName={styles.selectableSystemDropping}
        >
            {content}
        </CardDropTarget>
    );
};

const systemSlots = [0, 1, 2, 3];

/** The system identified in a slot of a target's scan order, if any. A slot that hasn't been identified holds 0, which would otherwise read as the hull. */
const identifiedSystem = (systemOrder: IArray<number> | null, systemIndex: number): ShipSystem | undefined => {
    const systemId = systemOrder?.[systemIndex];
    return systemId ? shipSystems[systemId] : undefined;
};

type NonRevealedProps = Pick<Props, 'id' | 'name' | 'relationship' | 'contactLabel' | 'appearance' | 'targetNumber' | 'totalTargets' | 'systemOrder' | 'scannedHull'>;

const NonRevealedContent = (props: NonRevealedProps) => (
    <div className={styles.notRevealedContent}>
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

        <p className={styles.prompt}>Play a scan card on this ship</p>

        <div className={styles.systemSelector}>
            {systemSlots.map(systemIndex => (
                <SelectableSystem
                    key={systemIndex}
                    systemIndex={systemIndex}
                    targetId={props.id}
                    targetName={props.contactLabel ? `${props.contactLabel} ${props.name}` : props.name}
                    system={identifiedSystem(props.systemOrder, systemIndex)}
                />
            ))}
        </div>
    </div>
);

export const ScienceTarget = (props: Props) => {
    const vulnerability = {
        vulnerability: props.identifiedVulnerability,
        weakPoint: props.weakPoint,
        canFindVulnerability: props.canFindVulnerability,
    };

    // Only one system can be revealed at a time, so we just assume that only one can be non null.
    // If all are null, we show the non-revealed content: the name and appearance of the target,
    // plus the system selector drop targets that only show when dragging a scan card.
    const content = props.scannedHelm
        ? <ScanHelmSystem {...props.scannedHelm} name={props.name} relationship={props.relationship} contactLabel={props.contactLabel} onClose={props.closeRevealedSystem} {...vulnerability} />
        : props.scannedTactical
            ? <ScanTacticalSystem {...props.scannedTactical} aimedAt={props.aimedAt ?? null} name={props.name} relationship={props.relationship} contactLabel={props.contactLabel} onClose={props.closeRevealedSystem} {...vulnerability} />
            : props.scannedScience
                ? <ScanScienceSystem {...props.scannedScience} name={props.name} relationship={props.relationship} contactLabel={props.contactLabel} onClose={props.closeRevealedSystem} {...vulnerability} />
                : props.scannedEngineer
                    ? <ScanEngineerSystem {...props.scannedEngineer} name={props.name} relationship={props.relationship} contactLabel={props.contactLabel} onClose={props.closeRevealedSystem} {...vulnerability} />
                    : (
                        <NonRevealedContent
                            id={props.id}
                            name={props.name}
                            relationship={props.relationship}
                            contactLabel={props.contactLabel}
                            appearance={props.appearance}
                            targetNumber={props.targetNumber}
                            totalTargets={props.totalTargets}
                            systemOrder={props.systemOrder}
                            scannedHull={props.scannedHull}
                        />
                    );

    return (
        <div className={classNames(styles.rootOuter, colorPalettes.primary)}>
            <div className={styles.rootInner}>
                <CardDropTarget
                    targetType="enemy"
                    id={props.id}
                    label={describeTarget(props.name, props.contactLabel, props.relationship)}
                    className={styles.dropTargetOverlay}
                    droppingClassName={styles.dropping}
                    couldDropClassName={styles.couldDrop}
                />
                {content}
            </div>
        </div>
    );
};
