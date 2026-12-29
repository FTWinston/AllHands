import { Snapshot } from '@colyseus/react';
import { EnemyTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { ObjectId, ScannedBaseInfo, WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { Button } from 'common-ui/components/Button';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import crewStyles from 'common-ui/CrewColors.module.css';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { RelationshipMarker } from 'common-ui/features/spacemap/components/RelationshipMarker';
import { relationshipNames } from 'common-ui/features/spacemap/utils/relationshipNames';
import { default as CardsIcon } from 'common-ui/icons/cards.svg?react';
import { default as CloseIcon } from 'common-ui/icons/close.svg?react';
import { SystemIcon } from 'common-ui/icons/systems';
import { classNames } from 'common-ui/utils/classNames';
import { PropsWithChildren, ReactNode } from 'react';
import { ContactLabel } from 'src/components/ContactLabel';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { default as PowerIcon } from 'src/features/header/assets/power.svg?react';
import styles from './ScanBase.module.css';
import { ScanEffects } from './ScanEffects';
import { ScanHand } from './ScanHand';

type Props = PropsWithChildren<{
    contentClassName?: string;
    targetName?: string;
    /** Whose side the scanned ship is on. */
    targetRelationship: RelationshipType;
    /** What the crew calls the scanned ship, such as "Alpha". */
    targetLabel?: string;
    targetId: ObjectId;
    system: CrewRoleName;
    /** The scanned system's current power level. */
    power: number;
    /** The status effects on the scanned system, unless the scan shows them itself. */
    effects?: Snapshot<ScannedBaseInfo>['effects'];
    /** Which side of the ship the scanned system is on, if any, for effects that depend on it. */
    side?: Snapshot<ScannedBaseInfo>['side'];
    /** The cards in the scanned system's hand, or null (or undefined) if science hasn't read it. */
    hand: Snapshot<ScannedBaseInfo>['hand'] | undefined;
    /** The deflector that would best open up this system, as its card, if science has found its vulnerability. */
    vulnerability: EnemyTargetedCardType | null;
    /** The weak point on this system, if a deflector has made one. */
    weakPoint?: Snapshot<WeakPointInfo> | null;
    /** Whether this system has a vulnerability left to find. It's taken to have if this is left out. */
    canFindVulnerability?: boolean;
    onClose?: () => void;
}>;

const VulnerabilityIcon = ({ className }: { className: string }) => (
    <svg className={className} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3 2.5 20h19z" />
        <path d="M12 10v4M12 17v.01" />
    </svg>
);

type SecondScanProps = {
    id: string;
    disabled?: boolean;
    icon: ReactNode;
    name: string;
    hint: string;
};

/** One of the two things a scan card can do to a system that's already revealed, shown only while dragging a scan card. */
const SecondScan = (props: SecondScanProps) => (
    <CardDropTarget
        targetType="scan"
        id={props.id}
        label={props.name}
        disabled={props.disabled}
        className={styles.secondScan}
        couldDropClassName={styles.secondScanCouldDrop}
        droppingClassName={styles.secondScanDropping}
    >
        {props.icon}
        <span className={styles.secondScanName}>{props.name}</span>
        <span className={styles.secondScanHint}>{props.hint}</span>
    </CardDropTarget>
);

export const ScanBase = (props: Props) => {
    const vulnerabilityName = props.vulnerability ? getCardDefinition(props.vulnerability).name : null;
    const relationshipName = relationshipNames[props.targetRelationship];
    const { weakPoint } = props;

    return (
        <div className={styles.root}>
            <div className={styles.header}>
                <span className={classNames(styles.systemChip, crewStyles[props.system])}>
                    <SystemIcon className={styles.systemIcon} system={props.system} />
                </span>

                <div className={styles.titles}>
                    <span className={styles.targetName}>
                        {/* There's no room for the word as well, but it's the marker that was beside it before the scan. */}
                        {relationshipName && <RelationshipMarker relationship={props.targetRelationship} className={styles.relationship} ariaLabel={relationshipName} />}
                        {/* A small phone only has room for one or the other, and the label matters more. */}
                        {!props.targetLabel && 'Scan · '}
                        <ContactLabel label={props.targetLabel} className={styles.targetLabel} />
                        {props.targetName}
                    </span>
                    <h2 className={styles.systemName}>{props.system}</h2>
                </div>

                <span className={styles.power} role="img" aria-label={`Power ${props.power}`} title="Power">
                    <PowerIcon className={styles.powerIcon} aria-hidden={true} />
                    {props.power}
                </span>

                <Button
                    className={styles.closeButton}
                    palette="grey"
                    outlined={true}
                    icon={<CloseIcon className={styles.closeIcon} />}
                    onClick={props.onClose}
                    ariaLabel="Close scan"
                />
            </div>

            <div className={classNames(styles.content, props.contentClassName)}>
                {props.children}
                {props.effects && <ScanEffects effects={props.effects} side={props.side} />}
            </div>

            {props.hand && <ScanHand className={styles.hand} cards={props.hand} />}

            {(vulnerabilityName || weakPoint) && (
                <div className={styles.vulnerability} role="status">
                    <VulnerabilityIcon className={styles.vulnerabilityIcon} />
                    <span className={styles.vulnerabilityText}>
                        <span className={styles.vulnerabilityHeading}>
                            {weakPoint ? `Weak point ${weakPoint.isOpen ? 'open' : 'forming'}: +${weakPoint.damageBonus}% damage` : 'Vulnerability found'}
                        </span>
                        {/* Someone else's science can have opened one that this ship's hasn't found. */}
                        {vulnerabilityName && (
                            <span>
                                {'Deflector: '}
                                <span className={styles.vulnerabilityName}>{vulnerabilityName}</span>
                            </span>
                        )}
                    </span>
                    {weakPoint && (
                        <span className={styles.weakPointProgress}>
                            <RadialProgress
                                progress={weakPoint.progress}
                                title={weakPoint.isOpen ? 'Time until the weak point closes' : 'Time until the weak point opens'}
                                backgroundColor="var(--panel)"
                            />
                        </span>
                    )}
                </div>
            )}

            {/* A scan card dropped on a revealed system either finds how to hurt it, or reads what it's about to do. */}
            <div className={styles.secondScans}>
                <SecondScan
                    id={`vuln/${props.targetId}/${props.system}`}
                    icon={<VulnerabilityIcon className={styles.secondScanIcon} />}
                    disabled={props.canFindVulnerability === false}
                    name="Find vulnerability"
                    hint="How to hurt it"
                />
                <SecondScan
                    id={`hand/${props.targetId}/${props.system}`}
                    disabled={!!props.hand}
                    icon={<CardsIcon className={styles.secondScanIcon} aria-hidden={true} />}
                    name="Read hand"
                    hint="What it'll do next"
                />
            </div>
        </div>
    );
};
