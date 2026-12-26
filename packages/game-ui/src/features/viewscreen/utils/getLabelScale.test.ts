import { describe, expect, it } from 'vitest';
import { getLabelScale } from './getLabelScale';

describe('getLabelScale', () => {
    it('grows with the screen, so labels take up as much of it', () => {
        const fullHd = getLabelScale({ width: 1920, height: 1080 });

        expect(fullHd).toBeGreaterThan(1.5);
        expect(getLabelScale({ width: 3840, height: 2160 })).toBeCloseTo(fullHd * 2);
    });

    it('goes by whichever way the screen is smaller', () => {
        const widescreen = getLabelScale({ width: 1920, height: 1080 });

        expect(getLabelScale({ width: 2560, height: 1080 })).toBeCloseTo(widescreen);
        expect(getLabelScale({ width: 1920, height: 1440 })).toBeCloseTo(widescreen);
    });

    it('never makes labels smaller than usual', () => {
        expect(getLabelScale({ width: 800, height: 450 })).toBe(1);
    });
});
