import { describe, expect, it } from 'vitest';
import { getLikelyRange, mean } from './statistics';

describe('getLikelyRange', () => {
    it('is honest about how little a few runs say', () => {
        const [low, high] = getLikelyRange(2, 4);
        expect(low).toBeLessThan(0.2);
        expect(high).toBeGreaterThan(0.8);

        const [lowOfMany, highOfMany] = getLikelyRange(200, 400);
        expect(highOfMany - lowOfMany).toBeLessThan(0.1);
        expect(getLikelyRange(0, 4)[0]).toBe(0);
        expect(getLikelyRange(4, 4)[1]).toBe(1);
    });
});

describe('mean', () => {
    it('is null for nothing', () => {
        expect(mean([1, 2, 6])).toBe(3);
        expect(mean([])).toBeNull();
    });
});
