import colorPalettes from 'common-ui/ColorPalette.module.css';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { classNames } from 'common-ui/utils/classNames';
import styles from './EvasionReadout.module.css';

type Props = {
    className?: string;
    /** How much harder the ship is to hit just now, in percentage points: what an enemy's hit roll subtracts. */
    evasion: number;
    /** Whether the ship is flying a maneuver, which is what gives it evasion. */
    maneuvering: boolean;
};

/**
 * Shows the ship's evasion right now, the same number an enemy's hit roll uses, as narrow as the Momentum readout beside it.
 * It's dimmed while no maneuver is being flown, as there's little or none to be had. Pressing it explains where evasion comes from.
 */
export const EvasionReadout = (props: Props) => {
    const evasion = Math.max(0, Math.round(props.evasion));

    return (
        <InfoPopup
            className={classNames(styles.evasion, colorPalettes.energy, props.maneuvering ? null : styles.idle, props.className)}
            name={`Evasion ${evasion}%`}
            description={(
                <>
                    How much less likely enemy shots are to hit the ship. Each maneuver has its own evasion, shown on its card, which counts for as long as it&apos;s being flown, and Momentum adds to it.
                    {' '}
                    {props.maneuvering
                        ? 'The ship is maneuvering.'
                        : 'The ship isn’t maneuvering, so it has little or none: fly something to dodge.'}
                </>
            )}
            ariaLabel={`Evasion ${evasion}%${props.maneuvering ? '' : ', not maneuvering'}. Show how it works.`}
        >
            <span className={styles.label}>Evasion</span>
            <span className={styles.value}>
                {evasion}
                %
            </span>
        </InfoPopup>
    );
};
