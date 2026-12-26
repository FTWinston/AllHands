import { EffectLevel } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { effects as sharedEffects } from './reactorEffects.shared';
import { default as ReducedPowerIcon } from './reduced-power.svg?react';

export const effects = defineUiEffects(sharedEffects, {
    reducedPower: {
        name: 'Reduced Power',
        description: <>
            Reactor damage has reduced this system's power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: ReducedPowerIcon,
    },
});
