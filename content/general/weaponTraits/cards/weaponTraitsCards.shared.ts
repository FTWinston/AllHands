import { defineCards } from 'common-data/content/SharedContent';

/** The damage a Glitch card does to its own system when it's played. */
export const glitchDamage = 2;

export const cards = defineCards({
    // What a hit from a glitching weapon puts in the hand of the crew system it lands on, one for each station, as every card belongs to one system.
    // It can only be got rid of by playing it, which damages that system.
    glitchHelm: {
        targetType: 'no-target',
        system: 'helm',
        traits: ['expendable', 'priority'],
        parameters: { cost: 0, damage: glitchDamage },
    },
    glitchScience: {
        targetType: 'no-target',
        system: 'science',
        traits: ['expendable', 'priority'],
        parameters: { cost: 0, damage: glitchDamage },
    },
    glitchTactical: {
        targetType: 'no-target',
        system: 'tactical',
        traits: ['expendable', 'priority'],
        parameters: { cost: 0, damage: glitchDamage },
    },
    glitchEngineer: {
        targetType: 'no-target',
        system: 'engineer',
        traits: ['expendable', 'priority'],
        parameters: { cost: 0, damage: glitchDamage },
    },
});
