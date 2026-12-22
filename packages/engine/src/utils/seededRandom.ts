import { Random } from 'common-data/classes/Random';

/** A deterministic random source (mulberry32), so generated content, and whole simulated games, can be reproduced. */
export function seededRandom(seed: number): Random {
    let a = seed >>> 0;
    return new Random(() => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
}
