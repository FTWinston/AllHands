import { defineEngineEffects } from 'engine/content/EngineContent';
import { effects as sharedEffects } from './hullEffects.shared';

export const effects = defineEngineEffects(sharedEffects, {
    // HullState switches the shields between these tunings as hull cards are played, and counts down any scrambling.
    shieldReinforced: {
        apply: () => true,
        remove: () => { },
    },
    shieldTunedEnergy: {
        apply: () => true,
        remove: () => { },
    },
    shieldTunedTorpedo: {
        apply: () => true,
        remove: () => { },
    },
    shieldScrambled: {
        apply: () => true,
        remove: () => { },
    },
});
