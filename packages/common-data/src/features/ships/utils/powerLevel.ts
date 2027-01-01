import { CardParametersBase } from '../../cards/types/CardParameters';

/** The most power a system can have. */
export const MAX_POWER_LEVEL = 5;

/**
 * How much faster, in percent, each level of helm power above a maneuver's cost makes it, at both moving and turning.
 * Below its cost a maneuver can't be flown at all, so this never slows one down.
 */
export const helmSpeedPerSparePower = 10;

/** How much more damage each shot from a weapon does for each level of tactical power above the weapon's cost. The strongest weapons cost the most, so gain the least. */
export const damagePerSparePower = 1;

/**
 * How much damage tactical's power adds to each shot from a weapon, given the weapon's parameters, with its modifiers.
 * Being short of power takes nothing off, and a weapon that does no damage doesn't start to.
 */
export function getSparePowerDamage(powerLevel: number, weapon: CardParametersBase): number {
    return (weapon['damage'] ?? 0) > 0 ? Math.max(0, powerLevel - (weapon['cost'] ?? 0)) * damagePerSparePower : 0;
}
