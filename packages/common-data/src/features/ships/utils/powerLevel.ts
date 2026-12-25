/** The most power a system can have. */
export const MAX_POWER_LEVEL = 5;

/**
 * How much faster, in percent, each level of helm power above a maneuver's cost makes it, at both moving and turning.
 * Below its cost a maneuver can't be flown at all, so this never slows one down.
 */
export const helmSpeedPerSparePower = 10;
