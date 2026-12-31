/** How close another ship has to be to one hit by a weapon with the blast trait to be caught by the blast, in world units. */
export const blastRadius = 4;

/** The percentage of a blast weapon's damage that each other ship caught by its blast takes. */
export const blastDamagePercent = 50;

/** The damage that the effect an irradiating weapon leaves on the system it hits does to it each time it ticks. */
export const irradiationDamagePerTick = 1;

/** How much power the effect a draining weapon leaves on the system it hits takes from it. */
export const drainingPowerLoss = 1;

/** How much less accurate, in percentage points, the effect a jolting weapon leaves on the ship it hits makes that ship's weapons. */
export const joltingAccuracyLoss = 15;

/** How many of the cards that the system hit by a corrupting weapon would draw next become unstable. */
export const corruptingCardCount = 2;

/** How many card draws the system hit by a disrupting weapon skips: another hit tops it back up to this many. */
export const disruptingDrawsSkipped = 2;

/** The damage that the Feedback a resonating weapon leaves on the system it hits does to it each time it draws a card. */
export const resonatingFeedbackDamage = 1;

/** How much more damage, in percent, the system hit by an annihilating weapon takes from everything while its Antiproton Residue lasts. */
export const annihilatingDamageIncrease = 25;

/** How much more accurate, in percentage points, shots aimed at the system hit by a marking weapon are while its Tetryon Saturation lasts. */
export const markingAccuracyIncrease = 20;

/** How much slower, in percent, the maneuvers of a ship hit by an ensnaring weapon are while its Graviton Drag lasts. */
export const ensnaringSlowdown = 30;

/** How long a cumbersome weapon takes to aim once it's fired, in ms, before it shoots. Its target has to stay in its firing arc and range all the while. */
export const cumbersomeAimTime = 2000;
