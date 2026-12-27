import { Random } from 'common-data/classes/Random';

/** A deterministic random source (mulberry32), so generated content, and whole simulated games, can be reproduced. */
export class SeededRandom extends Random {
    /** Everything that decides what comes next. It's also a seed: another source that starts from it carries on as this one would. */
    state: number;

    constructor(seed: number) {
        super(() => this.next());
        this.state = seed >>> 0;
    }

    private next(): number {
        this.state = (this.state + 0x6D2B79F5) >>> 0;
        let t = this.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
}

export const seededRandom = (seed: number) => new SeededRandom(seed);
