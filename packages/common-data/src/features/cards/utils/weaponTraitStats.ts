/** How close another ship has to be to one hit by a weapon with the blast trait to be caught by the blast, in world units. */
export const blastRadius = 4;

/** The percentage of a blast weapon's damage that each other ship caught by its blast takes. */
export const blastDamagePercent = 50;

/** The damage that the effect an irradiating weapon leaves on the system it hits does to it each time it ticks. */
export const irradiationDamagePerTick = 1;

/** How much power the effect a sapping weapon leaves on the system it hits takes from it. */
export const sappingPowerLoss = 1;

/** How much less accurate, in percentage points, the effect a suppressing weapon leaves on the ship it hits makes that ship's weapons. */
export const suppressingAccuracyLoss = 15;

/** How many of the cards that the system hit by a corrupting weapon would draw next become unstable. */
export const corruptingCardCount = 2;

/** How long a cumbersome weapon's target has to be held in its firing arc and range before it can fire, in ms. */
export const cumbersomeAimTime = 2000;
