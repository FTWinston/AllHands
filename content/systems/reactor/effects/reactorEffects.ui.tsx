import { EffectLevel } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as ReactorBreachIcon } from './reactor-breach.svg?react';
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
    reactorBreach: {
        name: 'Reactor Breach',
        description: <>The reactor has breached, and the ship will be destroyed. This can't be removed or delayed.</>,
        image: ReactorBreachIcon,
    },
});
