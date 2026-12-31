import { momentumDecayInterval, momentumWindow } from 'common-data/features/ships/utils/momentum';
import { EffectLevel } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as MomentumIcon } from 'common-ui/icons/momentum.svg?react';
import { default as AttackRunIcon } from './attack-run.svg?react';
import { effects as sharedEffects, momentumEvasionPerLevel, momentumSpeedPerLevel, overdriveFlux, overdriveMomentum } from './helmEffects.shared';
import { default as HoldingSteadyIcon } from './holding-steady.svg?react';
import { default as JinkingIcon } from './jinking.svg?react';
import { default as OverdriveIcon } from './overdrive.svg?react';
import { default as ScreenedIcon } from './screened.svg?react';
import { default as ShadowingIcon } from './shadowing.svg?react';
import { default as WorkingTheAngleIcon } from './working-the-angle.svg?react';

export const effects = defineUiEffects(sharedEffects, {
    momentum: {
        name: 'Momentum',
        description: <>
            {`Built by Momentum cards: starting one within ${momentumWindow / 1000} seconds of finishing a maneuver adds a level, and some add more. Each level makes every maneuver ${momentumSpeedPerLevel}% faster, and gives the ship ${momentumEvasionPerLevel}% more evasion. A hit on the ship takes one away, and sitting still loses one every ${momentumDecayInterval / 1000} seconds. Cards that spend it draw a card. Currently at level `}
            <EffectLevel />
            .
        </>,
        keyword: `Each level makes your maneuvers ${momentumSpeedPerLevel}% faster and adds ${momentumEvasionPerLevel}% evasion, up to ${sharedEffects.momentum.maxLevel} levels. You lose a level when you're hit, and while you sit still.`,
        image: MomentumIcon,
    },
    holdingSteady: {
        name: 'Holding Steady',
        description: <>
            The ship is holding still, aimed at its target, making its weapons
            {' '}
            <EffectLevel />
            % more accurate.
        </>,
        image: HoldingSteadyIcon,
    },
    jinking: {
        name: 'Jinking',
        description: <>
            The ship is flying evasive maneuvers, making its weapons
            {' '}
            <EffectLevel />
            % less accurate.
        </>,
        image: JinkingIcon,
    },
    shadowing: {
        name: 'Shadowing',
        description: <>The ship is shadowing another. While it stays behind that ship, in its rear arc, the ship&apos;s weapons ignore that ship&apos;s evasion.</>,
        image: ShadowingIcon,
    },
    workingTheAngle: {
        name: 'Working the Angle',
        description: <>The ship is keeping off one side of another. While it stays there, the ship&apos;s weapons are more accurate against the systems on that side.</>,
        image: WorkingTheAngleIcon,
    },
    attackRun: {
        name: 'Attack Run',
        description: <>
            The ship is on an attack run: tactical has
            {' '}
            <EffectLevel />
            {' '}
            more power.
        </>,
        image: AttackRunIcon,
    },
    screened: {
        name: 'Screened',
        description: <>Another ship is interposing for this one. Hostile shots at it are taken by that ship instead, if it's in the way.</>,
        image: ScreenedIcon,
    },
    overdrive: {
        name: 'Overdrive',
        description: <>{`The engines are pushed past their limit. Each maneuver started gains ${overdriveMomentum} more Momentum, and puts ${overdriveFlux} Flux on the helm system.`}</>,
        image: OverdriveIcon,
    },
});
