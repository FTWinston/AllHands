/** How long a bolt takes to reach its target, in game-time milliseconds. It's quick, as the shot's damage is done the moment it's fired. */
export const boltFlightTime = 200;

/** How many bolts are fired by each shot, and how long after each one the next is, in milliseconds. */
const boltCount = 4;
const boltInterval = 100;

/** How far bolts that miss fly before they've faded away, as a multiple of how far away their target is. */
export const missedBoltReach = 2.5;

/** How long a burst of bolts lasts, in game-time milliseconds, including any that miss. */
export const boltBurstDuration = (boltCount - 1) * boltInterval + boltFlightTime * missedBoltReach;

export type Bolt = {
    /** Which side of the line to the target it's on, as they're fired from each side in turn: 1 or -1. */
    side: 1 | -1;
    /** How far it's got, where 0 is where it was fired from, and 1 is its target. It's only more than that for one that missed. */
    progress: number;
};

/** The bolts that are in flight, so long after a shot was fired. */
export function getBoltsInFlight(elapsed: number, missed: boolean): Bolt[] {
    const bolts: Bolt[] = [];

    for (let i = 0; i < boltCount; i++) {
        const progress = (elapsed - i * boltInterval) / boltFlightTime;

        if (progress >= 0 && progress < (missed ? missedBoltReach : 1)) {
            bolts.push({ side: i % 2 ? -1 : 1, progress });
        }
    }

    return bolts;
}

/** When the last bolt is fired, in milliseconds after the first. */
export const lastBoltTime = (boltCount - 1) * boltInterval;
