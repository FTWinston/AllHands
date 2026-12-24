import { describe, expect, it } from 'vitest';
import { getCooldownFraction } from './getCooldownFraction';

describe('getCooldownFraction', () => {
    const cooldown = { startTime: 1000, endTime: 3000 };

    it('goes from 0 to 1 over the cooldown', () => {
        expect(getCooldownFraction(cooldown, 1500)).toBe(0.25);
        expect(getCooldownFraction(cooldown, 2000)).toBe(0.5);
        expect(getCooldownFraction(cooldown, 2998)).toBeCloseTo(0.999);
    });

    it('is 0 before the cooldown starts, and once it\'s over', () => {
        expect(getCooldownFraction(cooldown, 0)).toBe(0);
        expect(getCooldownFraction(cooldown, 1000)).toBe(0);
        expect(getCooldownFraction(cooldown, 3000)).toBe(0);
        expect(getCooldownFraction(cooldown, 9000)).toBe(0);
    });

    it('is 0 without a cooldown, or with one that takes no time', () => {
        expect(getCooldownFraction(null, 2000)).toBe(0);
        expect(getCooldownFraction(undefined, 2000)).toBe(0);
        expect(getCooldownFraction({ startTime: 2000, endTime: 2000 }, 2000)).toBe(0);
        expect(getCooldownFraction({ startTime: 3000, endTime: 1000 }, 2000)).toBe(0);
    });
});
