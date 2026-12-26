import { joltingAccuracyLoss } from 'common-data/features/cards/utils/weaponTraitStats';
import { EffectLevel } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as DisruptGenerationIcon } from './disrupt-generation.svg?react';
import { default as DrainedIcon } from './drained.svg?react';
import { default as HackedIcon } from './hacked.svg?react';
import { default as IrradiatedIcon } from './irradiated.svg?react';
import { default as JoltedIcon } from './jolted.svg?react';
import { effects as sharedEffects } from './weaponTraitsEffects.shared';

export const effects = defineUiEffects(sharedEffects, {
    irradiated: {
        name: 'Irradiated',
        description: <>
            A weapon hit has irradiated this system. It takes
            {' '}
            <EffectLevel />
            {' '}
            damage every few seconds until the radiation fades.
        </>,
        image: IrradiatedIcon,
    },
    drained: {
        name: 'Drained',
        description: <>
            A weapon hit is draining this system's power, reducing it by
            {' '}
            <EffectLevel />
            {' '}
            for a while.
        </>,
        image: DrainedIcon,
    },
    hacked: {
        name: 'Hacked',
        description: <>A weapon hit has hacked this system. None of its cards can be played for a while.</>,
        image: HackedIcon,
    },
    jolted: {
        name: 'Jolted',
        description: <>
            A weapon hit has jolted this ship off its aim: its weapons are
            {' '}
            {joltingAccuracyLoss}
            % less accurate for a moment.
        </>,
        image: JoltedIcon,
    },
    disruptGeneration: {
        name: 'Disrupted',
        description: <>
            This system is being disrupted, and will skip its next
            {' '}
            <EffectLevel />
            {' '}
            card draws.
        </>,
        image: DisruptGenerationIcon,
    },
});
