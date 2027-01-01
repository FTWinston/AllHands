import { describe, expect, it } from 'vitest';
import { getRipplesInFlight, lastRippleTime, rippleFlightTime, ripplesDuration } from './ripples';

describe('getRipplesInFlight', () => {
    it('sends ripples one after another, each gone once it reaches its target', () => {
        expect(getRipplesInFlight(0, false)).toEqual([0]);
        expect(getRipplesInFlight(rippleFlightTime - 1, false)).toHaveLength(3);
        expect(getRipplesInFlight(rippleFlightTime, false)[0]).toBeLessThan(1);
        expect(getRipplesInFlight(lastRippleTime + rippleFlightTime, false)).toEqual([]);
    });

    it('has ones that miss carry on, until the shot is over', () => {
        expect(getRipplesInFlight(rippleFlightTime * 1.5, true)[0]).toBe(1.5);
        expect(getRipplesInFlight(ripplesDuration - 1, true)).toHaveLength(1);
        expect(getRipplesInFlight(ripplesDuration, true)).toEqual([]);
    });
});
