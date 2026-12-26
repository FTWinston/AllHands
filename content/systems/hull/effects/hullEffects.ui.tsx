import { tunedReductionPercent, reinforcedDrainPercent } from 'common-data/features/ships/utils/shieldStats';
import { EffectLevel } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { effects as sharedEffects } from './hullEffects.shared';
import { default as ShieldReinforcedIcon } from './shield-reinforced.svg?react';
import { default as ShieldScrambledIcon } from './shield-scrambled.svg?react';
import { default as ShieldTunedEnergyIcon } from './shield-tuned-energy.svg?react';
import { default as ShieldTunedTorpedoIcon } from './shield-tuned-torpedo.svg?react';

export const effects = defineUiEffects(sharedEffects, {
    shieldReinforced: {
        name: 'Reinforced',
        description: <>{`A shield tuning: the shields are drained ${100 - reinforcedDrainPercent}% less by the damage they absorb. Set by playing a shield emitter, until it runs out or another tuning replaces it.`}</>,
        image: ShieldReinforcedIcon,
    },
    shieldTunedEnergy: {
        name: 'Tuned: Energy',
        description: <>{`A shield tuning: hits from energy weapons do ${tunedReductionPercent}% less damage. Set by playing an energy tuning card, until it runs out or another tuning replaces it.`}</>,
        image: ShieldTunedEnergyIcon,
    },
    shieldTunedTorpedo: {
        name: 'Tuned: Torpedoes',
        description: <>{`A shield tuning: torpedo hits do ${tunedReductionPercent}% less damage. Set by playing a torpedo tuning card, until it runs out or another tuning replaces it.`}</>,
        image: ShieldTunedTorpedoIcon,
    },
    shieldScrambled: {
        name: 'Shields Scrambled',
        description: <>
            The shields have been scrambled, so the next
            {' '}
            <EffectLevel />
            {' '}
            hull cards that would tune them don't.
        </>,
        image: ShieldScrambledIcon,
    },
});
