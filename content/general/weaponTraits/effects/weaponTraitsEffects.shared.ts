import { defineEffects } from 'common-data/content/SharedContent';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';

/** How long a hit from an irradiating weapon keeps damaging the system it landed on. */
export const irradiatedDuration = 8_000;

/** How often a hit from an irradiating weapon damages the system it landed on. */
export const irradiatedInterval = 2_000;

/** How long a hit from a sapping weapon takes power from the system it landed on. */
export const sappedDuration = 8_000;

/** How long a hit from a hacking weapon stops the system it landed on from playing cards. */
export const hackedDuration = 4_000;

/** How long a hit from a suppressing weapon makes the ship it hit less accurate. */
export const suppressedDuration = 3_000;

// The effects that weapon traits leave on the system a shot lands on (see `applyWeaponTrait`). Another hit with the same trait starts the time over.
export const effects = defineEffects({
    /** Left by an irradiating weapon. Its level is the damage done to the system each time it ticks. */
    irradiated: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        duration: irradiatedDuration,
        tickInterval: irradiatedInterval,
    },
    /** Left by a sapping weapon. Its level is the power taken from the system. */
    sapped: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        duration: sappedDuration,
    },
    /** Left by a hacking weapon: every card in the system's hand is unplayable while it lasts. */
    hacked: {
        category: SystemEffectCategory.Negative,
        usesLevels: false,
        duration: hackedDuration,
    },
    /** Left on the tactical system of a ship hit by a suppressing weapon, wherever the hit landed: its weapons are less accurate while it lasts. */
    suppressed: {
        category: SystemEffectCategory.Negative,
        usesLevels: false,
        duration: suppressedDuration,
    },
});
