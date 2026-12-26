import { defineEffects } from 'common-data/content/SharedContent';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';

/** How long a hit from an irradiating weapon keeps damaging the system it landed on. */
export const irradiatedDuration = 8_000;

/** How often a hit from an irradiating weapon damages the system it landed on. */
export const irradiatedInterval = 2_000;

/** How long a hit from a draining weapon takes power from the system it landed on. */
export const drainedDuration = 8_000;

/** How long a hit from a hacking weapon stops the system it landed on from playing cards. */
export const hackedDuration = 4_000;

/** How long a hit from a jolting weapon makes the ship it hit less accurate. */
export const joltedDuration = 3_000;

// The effects that weapon traits leave on the system a shot lands on (see `applyWeaponTrait`). Another hit with the same trait starts the time over.
export const effects = defineEffects({
    /** Left by an irradiating weapon. Its level is the damage done to the system each time it ticks. */
    irradiated: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        duration: irradiatedDuration,
        tickInterval: irradiatedInterval,
    },
    /** Left by a draining weapon. Its level is the power taken from the system. */
    drained: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        duration: drainedDuration,
    },
    /** Left by a hacking weapon: every card in the system's hand is unplayable while it lasts. Only crew systems' cards are played by choice, so only they can be hacked. */
    hacked: {
        category: SystemEffectCategory.Negative,
        systems: crewRoleNames,
        usesLevels: false,
        duration: hackedDuration,
    },
    /** Left on the tactical system of a ship hit by a jolting weapon, wherever the hit landed: its weapons are less accurate while it lasts. */
    jolted: {
        category: SystemEffectCategory.Negative,
        systems: ['tactical'],
        usesLevels: false,
        duration: joltedDuration,
    },
    /** Left by a disrupting weapon: the system skips its next few card draws. Its level is how many. */
    disruptGeneration: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
    },
});
