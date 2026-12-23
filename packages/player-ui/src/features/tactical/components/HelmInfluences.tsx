import colorPalettes from 'common-ui/ColorPalette.module.css';
import { classNames } from 'common-ui/utils/classNames';
import { getHelmInfluences, HelmInfluenceState } from '../utils/helmInfluence';
import styles from './HelmInfluences.module.css';

type Props = HelmInfluenceState & {
    /** The target currently shown, as some of what the helm does applies to one ship only. */
    currentTargetId: string | null;
};

const palettes = {
    good: colorPalettes.good,
    bad: colorPalettes.danger,
};

/**
 * Badges for whatever the helm is doing that changes how well the ship's weapons hit, or how much power tactical has, so that tactical can ask for it to be kept up, or stopped.
 * They're laid over the top of the target panel's drawing, so they take no room, and nothing moves as they come and go.
 */
export const HelmInfluences = (props: Props) => {
    const influences = getHelmInfluences(props, props.currentTargetId);

    if (influences.length === 0) {
        return null;
    }

    return (
        <ul className={styles.influences} aria-label="Helm's effect on tactical">
            {influences.map(influence => (
                <li key={influence.id} className={classNames(styles.influence, palettes[influence.effect])}>
                    <span className={styles.text}>{influence.text}</span>
                    <span className={styles.shortText}>{influence.shortText}</span>
                </li>
            ))}
        </ul>
    );
};
