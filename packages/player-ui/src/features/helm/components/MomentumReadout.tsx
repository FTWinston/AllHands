import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { systemEffectDefinitions } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { Cooldown } from 'common-data/types/Cooldown';
import { EffectLevelContext } from 'common-ui/components/EffectLevelContext';
import { default as MomentumIcon } from 'common-ui/icons/momentum.svg?react';
import { classNames } from 'common-ui/utils/classNames';
import { getSystemEffectDefinition } from 'common-ui/utils/getUiSystemEffectDefinition.js';
import { useRef } from 'react';
import { NumberIndicator } from 'src/features/header/components/NumberIndicator';
import { useVisibilityAnimation } from 'src/hooks/useVisibilityAnimation';
import styles from './MomentumReadout.module.css';

/** How long the readout takes to fade in or out, in ms. */
const fadeDuration = 300;

/** The most Momentum a helm can hold. */
export const maxMomentum = systemEffectDefinitions.momentum.maxLevel;

type Props = {
    /** How many levels of Momentum the ship has. */
    level: number;
    /** When the ship next loses a level, if it's sitting still. */
    fade?: Cooldown | null;
    /** The window in which starting a maneuver would add a level, while there is one. */
    followOn?: Cooldown | null;
};

/**
 * Shows how many levels of Momentum the ship has, as an indicator in the helm's header. A ring around it is full for as long as the ship is moving,
 * and drains as the ship sits still, until it loses a level. For the moment after a maneuver ends in which starting another would add a level,
 * a green, pulsing ring drains instead. Pressing it explains how Momentum works.
 * It's only there while there's Momentum, or a follow on to gain the first level from, and fades in and out as that comes and goes.
 */
export const MomentumReadout = (props: Props) => {
    const currentLevel = Math.max(0, Math.min(maxMomentum, Math.floor(props.level)));
    const currentFollowOn = props.followOn ?? null;
    const present = currentLevel > 0 || currentFollowOn !== null;
    const animation = useVisibilityAnimation(present, fadeDuration);

    // While fading out there's no Momentum or follow on left to show, so it keeps showing the last it had.
    const lastPresent = useRef({ level: currentLevel, followOn: currentFollowOn, fade: props.fade });
    if (present) {
        lastPresent.current = { level: currentLevel, followOn: currentFollowOn, fade: props.fade };
    }
    const { level, followOn, fade } = lastPresent.current;

    if (!animation.visible) {
        return null;
    }

    return (
        <EffectLevelContext.Provider value={{ level, category: SystemEffectCategory.Positive }}>
            <NumberIndicator
                className={classNames(styles.momentum, followOn ? styles.followOn : null, animation.isEntering || animation.isExiting ? styles.faded : null)}
                value={level}
                icon={MomentumIcon}
                palette={followOn ? 'good' : 'primary'}
                name="Momentum"
                description={getSystemEffectDefinition('momentum').description}
                ariaLabel={`Momentum ${level} of ${maxMomentum}${followOn ? ', follow on now to gain a level' : ''}. Show how it works.`}
                generation={followOn ?? fade}
                generationTitle={followOn ? 'Time left to follow on' : 'Time until Momentum is lost'}
                generationDrains
            />
        </EffectLevelContext.Provider>
    );
};
