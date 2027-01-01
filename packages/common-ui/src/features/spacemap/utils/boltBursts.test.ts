import { describe, expect, it } from 'vitest';
import { boltBurstDuration, boltFlightTime, getBoltsInFlight, lastBoltTime } from './boltBursts';

describe('getBoltsInFlight', () => {
    it('fires one after another, from each side in turn', () => {
        expect(getBoltsInFlight(0, false)).toEqual([{ side: 1, progress: 0 }]);

        const [first, second] = getBoltsInFlight(boltFlightTime * 0.75, false);
        expect(first).toEqual({ side: 1, progress: 0.75 });
        expect(second.side).toBe(-1);
        expect(second.progress).toBeLessThan(first.progress);
    });

    it('is done with each bolt as it hits', () => {
        expect(getBoltsInFlight(lastBoltTime + boltFlightTime - 1, false)).toHaveLength(1);
        expect(getBoltsInFlight(lastBoltTime + boltFlightTime, false)).toEqual([]);
    });

    it('has bolts that miss carry on past their target, until the burst ends', () => {
        expect(getBoltsInFlight(boltBurstDuration - 1, true)[0].progress).toBeGreaterThan(1);
        expect(getBoltsInFlight(boltBurstDuration, true)).toEqual([]);
    });
});
