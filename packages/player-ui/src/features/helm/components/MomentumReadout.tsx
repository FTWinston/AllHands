import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { systemEffectDefinitions } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { Cooldown } from 'common-data/types/Cooldown';
import colorPalettes from 'common-ui/ColorPalette.module.css';
import { EffectLevelContext } from 'common-ui/components/EffectLevelContext';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import { classNames } from 'common-ui/utils/classNames';
import { getSystemEffectDefinition } from 'common-ui/utils/getUiSystemEffectDefinition.js';
import styles from './MomentumReadout.module.css';

/** The most Momentum a helm can hold. */
export const maxMomentum = systemEffectDefinitions.momentum.maxLevel;

type Props = {
    className?: string;
    /** How many levels of Momentum the ship has. */
    level: number;
    /** When the ship next loses a level, if it's sitting still. */
    fade?: Cooldown | null;
    /** The window in which starting a maneuver would add a level, while there is one. */
    followOn?: Cooldown | null;
};

/**
 * Shows how many levels of Momentum the ship has, in pips. While it has any, a ring around the readout is full for as long as the ship is moving,
 * and drains as the ship sits still, until it loses a level. For the moment after a maneuver ends in which starting another would add a level,
 * a brighter ring drains instead, and the label says to follow on. Pressing it explains how Momentum works.
 */
export const MomentumReadout = (props: Props) => {
    const level = Math.max(0, Math.min(maxMomentum, Math.floor(props.level)));
    const followOn = props.followOn ?? null;

    return (
        <EffectLevelContext.Provider value={{ level, category: SystemEffectCategory.Positive }}>
            <InfoPopup
                className={classNames(styles.momentum, colorPalettes.primary, level > 0 || followOn ? styles.ringed : null, followOn ? styles.followOn : null, props.className)}
                name="Momentum"
                description={getSystemEffectDefinition('momentum').description}
                ariaLabel={`Momentum ${level} of ${maxMomentum}${followOn ? ', follow on now to gain a level' : ''}. Show how it works.`}
            >
                {followOn ? (
                    <RadialProgress
                        className={styles.followOnRing}
                        progress={followOn}
                        visualAdjustment={fraction => 1 - fraction}
                        title="Time left to follow on"
                    />
                ) : level > 0 && (
                    <RadialProgress
                        className={styles.fade}
                        progress={props.fade}
                        visualAdjustment={fraction => 1 - fraction}
                        title="Time until Momentum is lost"
                    />
                )}
                <span className={styles.label}>{followOn ? 'Follow on!' : 'Momentum'}</span>
                <span className={styles.pips} aria-hidden="true">
                    {new Array<number>(maxMomentum).fill(0).map((_, index) => (
                        <span key={index} className={index < level ? styles.pipFilled : styles.pip}>{index < level ? '●' : '○'}</span>
                    ))}
                </span>
            </InfoPopup>
        </EffectLevelContext.Provider>
    );
};
