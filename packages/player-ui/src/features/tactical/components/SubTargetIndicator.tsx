import { getAspectSide, SystemSide } from 'common-data/features/ships/types/SystemSide';
import { SubTargetInfo } from 'common-data/features/space/types/GameObjectInfo';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { classNames } from 'common-ui/utils/classNames';
import { getSubTargetDescription } from 'common-ui/utils/getSubTargetDescription';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import styles from './SubTargetIndicator.module.css';

type Props = {
    subTarget: SubTargetInfo;
    targetId: string;
    index: number;
    /** Whether it can't be aimed at just now, as it's on the far side of its ship. */
    disabled?: boolean;
    hidden?: boolean;
};

const sideLabels: Record<SystemSide, string> = {
    bow: 'Bow',
    port: 'Port',
    starboard: 'Starboard',
    stern: 'Stern',
};

/** Where on its ship a system on each side is, and where it can't be hit from: the side opposite it. */
const sideDescriptions: Record<SystemSide, string> = {
    bow: "It's at the bow of the ship, so can't be hit from behind it.",
    port: "It's on the port side of the ship, so can't be hit from its starboard side.",
    starboard: "It's on the starboard side of the ship, so can't be hit from its port side.",
    stern: "It's at the stern of the ship, so can't be hit from in front of it.",
};

export const SubTargetIndicator = (props: Props) => {
    // TODO: different descriptions for vulnerabilities as opposed to just targeting a system.
    const { name, description, image } = getSubTargetDescription(props.subTarget.system);

    // Vulnerability sub-targets have an id of 'system:vulnerabilityId', whereas plain system sub-targets just use the system name.
    const isVulnerability = props.subTarget.id.includes(':');

    // Which side of the ship it's on, which tactical can tell helm to get round to.
    const side = props.subTarget.aspect === null ? null : getAspectSide(props.subTarget.aspect);
    const fullDescription = side
        ? (
            <>
                {description}
                {' '}
                {sideDescriptions[side]}
                {props.disabled ? ' The ship is on the wrong side of it to hit it just now.' : ''}
            </>
        )
        : description;

    return (
        <CardDropTarget
            targetType="enemy"
            id={`${props.targetId}:${props.subTarget.id}`}
            disabled={props.disabled}
            className={classNames(styles.dropTarget, props.disabled ? styles.obscured : null)}
            // @ts-expect-error CSS custom property
            style={{ '--index': props.index }}
        >
            <InfoPopup
                className={styles.vulnerability}
                name={name}
                description={fullDescription}
                palette={isVulnerability ? 'good' : 'danger'}
            >
                {image}
            </InfoPopup>

            {side && (
                <span className={styles.side}>
                    {sideLabels[side]}
                </span>
            )}
        </CardDropTarget>
    );
};
