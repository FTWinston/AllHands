import { Snapshot } from '@colyseus/react';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { ObjectId, ScannedBaseInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { Button } from 'common-ui/components/Button';
import crewStyles from 'common-ui/CrewColors.module.css';
import { RelationshipMarker } from 'common-ui/features/spacemap/components/RelationshipMarker';
import { relationshipNames } from 'common-ui/features/spacemap/utils/relationshipNames';
import { default as CloseIcon } from 'common-ui/icons/close.svg?react';
import { SystemIcon } from 'common-ui/icons/systems';
import { classNames } from 'common-ui/utils/classNames';
import { getSystemEffectDefinition } from 'common-ui/utils/getUiSystemEffectDefinition.js';
import { PropsWithChildren } from 'react';
import { ContactLabel } from 'src/components/ContactLabel';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ActiveCardInfo } from 'src/features/cardui/components/DragCardProvider';
import { EffectIndicator } from 'src/features/engineer/components/EffectIndicator';
import { default as PowerIcon } from 'src/features/header/assets/power.svg?react';
import styles from './ScanBase.module.css';

/** What every scan of one of a ship's systems is given, besides what's particular to that system. */
export type ScanTargetProps = {
    name: string;
    /** Whose side the scanned ship is on. */
    relationship: RelationshipType;
    /** What the crew calls the scanned ship, such as "Alpha". */
    contactLabel?: string;
    /** Which of the ship's scan slots this system is in, for playing more scan cards on it. */
    systemIndex: number;
    /** Whether this system has a vulnerability left to find. It's taken to have if this is left out. */
    canFindVulnerability?: boolean;
    onClose: () => void;
};

type Props = PropsWithChildren<ScanTargetProps & {
    contentClassName?: string;
    targetId: ObjectId;
    system: CrewRoleName;
    /** The scanned system's current power level. */
    power: number;
    /** The status effects on the scanned system, of which the harmful ones are shown, unless the scan shows them itself. */
    effects?: Snapshot<ScannedBaseInfo>['effects'];
    /** Which side of the ship the scanned system is on, if any, for effects that depend on it. */
    side?: Snapshot<ScannedBaseInfo>['side'];
}>;

/** Scan cards that do nothing to a system once its vulnerability has been found, so the server would refuse them. Any other has an effect of its own. */
const cardsOnlyForFinding: readonly CardType[] = ['passiveScan', 'coherentBeamScan', 'coherentChronitonScan', 'invertedChronitonScan'];

const acceptsAnyCard = () => true;
const acceptsCardWithEffect = ({ cardType }: ActiveCardInfo) => !cardsOnlyForFinding.includes(cardType);

/** The harmful effects on a system, small enough to go beside its name. Each can be tapped to say what it does. The engineer's scan shows the rest. */
const HarmfulEffects = ({ effects, side }: Pick<Props, 'side'> & { effects: NonNullable<Props['effects']> }) => {
    const harmful = effects
        .map(effect => ({ effect, definition: getSystemEffectDefinition(effect.type) }))
        .filter(({ definition }) => definition.category === SystemEffectCategory.Negative);

    return harmful.length > 0 && (
        <ul className={styles.effects} aria-label="Harmful effects">
            {harmful.map(({ effect, definition }) => (
                <li key={effect.type} className={styles.effect}>
                    <EffectIndicator
                        image={definition.image}
                        category={definition.category}
                        name={definition.name}
                        description={definition.description}
                        progress={effect.progress}
                        level={definition.usesLevels ? effect.level : undefined}
                        hideLevel
                        side={side}
                        isOtherShip
                    />
                </li>
            ))}
        </ul>
    );
};

export const ScanBase = (props: Props) => {
    const relationshipName = relationshipNames[props.relationship];
    const { canFindVulnerability = true } = props;

    return (
        <div className={styles.root}>
            <div className={styles.header}>
                <span className={classNames(styles.systemChip, crewStyles[props.system])}>
                    <SystemIcon className={styles.systemIcon} system={props.system} />
                </span>

                <div className={styles.titles}>
                    <span className={styles.targetName}>
                        {/* There's no room for the word as well, but it's the marker that was beside it before the scan. */}
                        {relationshipName && <RelationshipMarker relationship={props.relationship} className={styles.relationship} ariaLabel={relationshipName} />}
                        {/* A small phone only has room for one or the other, and the label matters more. */}
                        {!props.contactLabel && 'Scan · '}
                        <ContactLabel label={props.contactLabel} className={styles.targetLabel} />
                        {props.name}
                    </span>
                    <div className={styles.titleLine}>
                        <h2 className={styles.systemName}>{props.system}</h2>
                        {props.effects && <HarmfulEffects effects={props.effects} side={props.side} />}
                    </div>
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
            </div>

            {/* Shown over the readout while a scan card is held, as the card is played on the system as a whole. */}
            <div className={styles.scanAgain}>
                <CardDropTarget
                    targetType="scan"
                    id={`target/${props.targetId}/${props.systemIndex}`}
                    label={canFindVulnerability ? `Find the ${props.system} vulnerability` : `Scan ${props.system} again`}
                    canAcceptCard={canFindVulnerability ? acceptsAnyCard : acceptsCardWithEffect}
                    className={styles.scanAgainTarget}
                    couldDropClassName={styles.scanAgainCouldDrop}
                    droppingClassName={styles.scanAgainDropping}
                >
                    <SystemIcon className={styles.scanAgainIcon} system={props.system} />
                    <span className={styles.scanAgainName}>{canFindVulnerability ? 'Find vulnerability' : 'Scan again'}</span>
                    <span className={styles.scanAgainHint}>{canFindVulnerability ? 'Shows what to load' : 'Vulnerability already found'}</span>
                </CardDropTarget>
            </div>
        </div>
    );
};
