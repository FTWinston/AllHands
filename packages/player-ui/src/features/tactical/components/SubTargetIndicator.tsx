import { getAspectSide, SystemSide } from 'common-data/features/ships/types/SystemSide';
import { SubTargetInfo } from 'common-data/features/space/types/GameObjectInfo';
import { subTargetFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { classNames } from 'common-ui/utils/classNames';
import { getSubTargetDescription } from 'common-ui/utils/getSubTargetDescription';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import styles from './SubTargetIndicator.module.css';

type Props = {
    subTarget: SubTargetInfo;
    targetId: string;
    targetName: string;
    index: number;
    /** Whether it can't be aimed at just now, as it's on the far side of its ship. */
    disabled?: boolean;
    /** Whether it's on its way in or out, so can't be aimed at either. */
    hidden?: boolean;
};

const acceptNothing = () => false;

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
    const system = getSubTargetDescription(props.subTarget.system);
    const { image } = system;

    // Vulnerability sub-targets have an id of 'system:vulnerabilityId', whereas plain system sub-targets just use the system name.
    const isVulnerability = props.subTarget.id.includes(':');
    const damageBonus = props.subTarget.damageBonus ?? 0;

    const name = isVulnerability ? `Weak point: ${props.subTarget.system}` : system.name;
    const description = damageBonus > 0
        ? <>{`The next shot to hit this does ${damageBonus}% more damage.`}</>
        : system.description;

    // Which side of the ship it's on, which tactical can tell helm to get round to.
    const side = props.subTarget.aspect === null ? null : getAspectSide(props.subTarget.aspect);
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
            disabled={props.disabled}
            // Disabling it would replace its element, so it wouldn't animate.
            canAcceptCard={props.hidden ? acceptNothing : undefined}
            className={classNames(styles.dropTarget, props.disabled ? styles.obscured : null, props.hidden ? styles.hidden : null)}
            style={{ '--index': props.index }}
        >
            <InfoPopup
                className={classNames(styles.vulnerability, isVulnerability ? styles.weakPoint : null)}
                name={name}
                ariaLabel={[name, damageBonus > 0 && `${damageBonus}% more damage`, side && sideLabels[side].toLowerCase()].filter(Boolean).join(', ')}
                description={fullDescription}
                palette={isVulnerability ? 'good' : 'danger'}
            >
                {image}
            </InfoPopup>

            {damageBonus > 0 && (
                <span className={styles.bonus} aria-hidden="true">
                    {`+${damageBonus}%`}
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
