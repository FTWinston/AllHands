/** How soon after one maneuver ends the next has to start, in milliseconds, to add a level of Momentum. */
export const momentumWindow = 2000;

/** How long a ship has to sit still before it loses a level of Momentum, and then for each further level, in milliseconds. */
export const momentumDecayInterval = 3000;
