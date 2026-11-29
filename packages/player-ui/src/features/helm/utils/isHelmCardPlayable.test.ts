import { describe, expect, it } from 'vitest';
import { isHelmCardPlayable } from './isHelmCardPlayable';

describe('isHelmCardPlayable', () => {
    it('allows Drift only with some Momentum', () => {
        expect(isHelmCardPlayable({ type: 'drift' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe(false);
        expect(isHelmCardPlayable({ type: 'drift' }, { momentumLevel: 1, flyingSteadyPlatform: false })).toBe(true);
    });

    it('allows Juke only with the 2 Momentum it spends', () => {
        expect(isHelmCardPlayable({ type: 'juke' }, { momentumLevel: 1, flyingSteadyPlatform: false })).toBe(false);
        expect(isHelmCardPlayable({ type: 'juke' }, { momentumLevel: 2, flyingSteadyPlatform: false })).toBe(true);
    });

    it('allows Pirouette only with the 3 Momentum it spends', () => {
        expect(isHelmCardPlayable({ type: 'pirouette' }, { momentumLevel: 2, flyingSteadyPlatform: false })).toBe(false);
        expect(isHelmCardPlayable({ type: 'pirouette' }, { momentumLevel: 3, flyingSteadyPlatform: false })).toBe(true);
    });

    it('allows cards that only want Momentum without it, as well as those that never use it', () => {
        expect(isHelmCardPlayable({ type: 'punchIt' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe(true);
        expect(isHelmCardPlayable({ type: 'slowAndSteady' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe(true);
    });

    it('goes by the card as modified', () => {
        expect(isHelmCardPlayable({ type: 'juke', modifiers: { momentumCost: -1 } }, { momentumLevel: 1, flyingSteadyPlatform: false })).toBe(true);
    });

    it('allows Snap Roll only while a maneuver is being flown', () => {
        expect(isHelmCardPlayable({ type: 'snapRoll' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe(false);
        expect(isHelmCardPlayable({ type: 'snapRoll' }, { momentumLevel: 0, flyingSteadyPlatform: false, maneuvering: false })).toBe(false);
        expect(isHelmCardPlayable({ type: 'snapRoll' }, { momentumLevel: 0, flyingSteadyPlatform: false, maneuvering: true })).toBe(true);
    });

    it('allows Hold Fast only while a Gun Platform maneuver is being flown', () => {
        expect(isHelmCardPlayable({ type: 'holdFast' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe(false);
        expect(isHelmCardPlayable({ type: 'holdFast' }, { momentumLevel: 0, flyingSteadyPlatform: true })).toBe(true);
        expect(isHelmCardPlayable({ type: 'slowAndSteady' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe(true);
    });

    it('allows Bring About only with some Momentum, which it spends', () => {
        expect(isHelmCardPlayable({ type: 'bringAbout' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe(false);
        expect(isHelmCardPlayable({ type: 'bringAbout' }, { momentumLevel: 1, flyingSteadyPlatform: false })).toBe(true);
    });
});
