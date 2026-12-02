import { suppressingAccuracyLoss } from 'common-data/features/cards/utils/weaponTraitStats';
import { EffectLevel } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as ExampleIcon } from 'common-ui/icons/exampleIcon.svg?react';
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
        image: ExampleIcon,
    },
    sapped: {
        name: 'Sapped',
        description: <>
            A weapon hit is sapping this system's power, reducing it by
            {' '}
            <EffectLevel />
            {' '}
            for a while.
        </>,
        image: ExampleIcon,
    },
    hacked: {
        name: 'Hacked',
        description: <>A weapon hit has hacked this system. None of its cards can be played for a while.</>,
        image: ExampleIcon,
    },
    suppressed: {
        name: 'Suppressed',
        description: <>
            Weapon fire is putting this ship off its aim: its weapons are
            {' '}
            {suppressingAccuracyLoss}
            % less accurate for a moment.
        </>,
        image: ExampleIcon,
    },
});
