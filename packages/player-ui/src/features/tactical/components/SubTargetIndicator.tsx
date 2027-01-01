import { getAspectSide, SystemSide } from 'common-data/features/ships/types/SystemSide';
import { SubTargetInfo } from 'common-data/features/space/types/GameObjectInfo';
import { subTargetFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import { classNames } from 'common-ui/utils/classNames';
import { getSubTargetDescription } from 'common-ui/utils/getSubTargetDescription';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ActiveCardInfo, useActiveCard } from 'src/features/cardui/components/DragCardProvider';
import styles from './SubTargetIndicator.module.css';

type Props = {
    subTarget: SubTargetInfo;
    targetId: string;
    targetName: string;
    index: number;
    /** Whether it can't be aimed at just now, as it's on the far side of its ship. A weak point that's still forming can't be either, from any side. */
    disabled?: boolean;
    /** Whether it's on its way in or out, so can't be aimed at either. */
    hidden?: boolean;
};

const acceptNothing = () => false;

/** Only weapons are aimed at part of a ship: cards from the hand are played on the whole of it. */
const acceptWeapon = (card: ActiveCardInfo) => card.isNotInHand === true;

const sideLabels: Record<SystemSide, string> = {
    bow: 'Bow',
    port: 'Port',
    starboard: 'Starboard',
    stern: 'Stern',
};

/** Where on its ship something on each side is. */
const sidePlaces: Record<SystemSide, string> = {
    bow: 'at the bow',
    port: 'on the port side',
    starboard: 'on the starboard side',
    stern: 'at the stern',
};

/** Where something on each side can't be hit from, if it can be hit from most places: the side opposite it. */
const oppositeSides: Record<SystemSide, string> = {
    bow: 'behind it',
    port: 'its starboard side',
    starboard: 'its port side',
    stern: 'in front of it',
};

/** Where something on each side can be hit from, if only from off that side. */
const offSides: Record<SystemSide, string> = {
    bow: 'ahead of it',
    port: 'off its port side',
    starboard: 'off its starboard side',
    stern: 'behind it',
};

/** Where on its ship a sub-target is, and so where it can or can't be hit from: a system from anywhere but the far side of the ship (or from there too, for a called shot), and a vulnerability only from off its own side. */
function describeSide(side: SystemSide, arc: number) {
    if (arc >= Math.PI) {
        return `It's ${sidePlaces[side]} of the ship, but can be hit from anywhere just now.`;
    }

    return arc <= Math.PI / 2
        ? `It's ${sidePlaces[side]} of the ship, so can only be hit from ${offSides[side]}.`
        : `It's ${sidePlaces[side]} of the ship, so can't be hit from ${oppositeSides[side]}.`;
}

export const SubTargetIndicator = (props: Props) => {
    // Out of the way of the ship it's on, while a card that's played on the ship is being aimed.
    const activeCard = useActiveCard();
    const ignorePointer = !!activeCard && !activeCard.isAlternateDrag && !acceptWeapon(activeCard);

    const system = getSubTargetDescription(props.subTarget.system);
    const { image } = system;

    // Vulnerability sub-targets have an id of 'system:vulnerabilityId', whereas plain system sub-targets just use the system name.
    const isVulnerability = props.subTarget.id.includes(':');
    const weakPoint = props.subTarget.weakPoint ?? null;
    const isForming = weakPoint !== null && !weakPoint.isOpen;

    const name = isVulnerability ? `Weak point: ${props.subTarget.system}` : system.name;
    const description = weakPoint
        ? (
            <>
                {isForming ? 'This is still forming, so can\'t be hit yet. Once it opens, the ' : 'The '}
                {`next shot to hit it does ${weakPoint.damageBonus}% more damage`}
                {isForming ? ', but it doesn\'t stay open for long.' : ', if it hits before this closes.'}
            </>
        )
        : system.description;

    // Which side of the ship it's on, which tactical can tell helm to get round to.
    const aspect = props.subTarget.aspect ?? null;
    const side = aspect === null ? null : getAspectSide(aspect);
    const fullDescription = side
        ? (
            <>
                {description}
                {' '}
                {describeSide(side, props.subTarget.arc ?? subTargetFacingArc)}
                {props.disabled ? ' The ship is on the wrong side of it to hit it just now.' : ''}
            </>
        )
        : description;

    return (
        <CardDropTarget
            targetType="enemy"
            id={`${props.targetId}:${props.subTarget.id}`}
            label={`${name}, on ${props.targetName}`}
            disabled={props.disabled || isForming}
            // Disabling it would replace its element, so it wouldn't animate.
            canAcceptCard={props.hidden ? acceptNothing : acceptWeapon}
            className={classNames(styles.dropTarget, props.disabled ? styles.obscured : null, isForming ? styles.forming : null, props.hidden ? styles.hidden : null, ignorePointer ? styles.ignorePointer : null)}
            style={{ '--index': props.index }}
        >
            <InfoPopup
                className={classNames(styles.vulnerability, isVulnerability ? styles.weakPoint : null)}
                name={name}
                ariaLabel={[name, isForming && 'still forming', weakPoint && `${weakPoint.damageBonus}% more damage`, side && sideLabels[side].toLowerCase()].filter(Boolean).join(', ')}
                description={fullDescription}
                palette={isForming ? 'grey' : isVulnerability ? 'good' : 'danger'}
            >
                {weakPoint && (
                    <RadialProgress
                        progress={weakPoint.progress}
                        title={isForming ? 'Time until it opens' : 'Time until it closes'}
                    />
                )}
                {image}
            </InfoPopup>

            {weakPoint && (
                <span className={styles.bonus} aria-hidden="true">
                    {`+${weakPoint.damageBonus}%`}
                </span>
            )}

            {side && (
                <span className={styles.side}>
                    {sideLabels[side]}
                </span>
            )}
        </CardDropTarget>
    );
};
