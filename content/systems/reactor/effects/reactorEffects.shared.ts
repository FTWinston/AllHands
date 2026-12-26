import { defineEffects } from 'common-data/content/SharedContent';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';

export const effects = defineEffects({
    /** A level for each damaged reactor card. There's no most it can be, even once a system has no power left to lose, as each level is given back when a card is repaired. */
    reducedPower: {
        category: SystemEffectCategory.Neutral,
        usesLevels: true,
    },
    /** On the reactor, once it has no health left: the ship is destroyed when this runs out. */
    reactorBreach: {
        category: SystemEffectCategory.Negative,
        unremovable: true,
        usesLevels: false,
        duration: 3_000,
    },
});
