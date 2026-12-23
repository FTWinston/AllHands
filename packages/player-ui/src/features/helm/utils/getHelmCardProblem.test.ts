import { describe, expect, it } from 'vitest';
import { getHelmCardProblem } from './getHelmCardProblem';

describe('getHelmCardProblem', () => {
    it('allows Drift only with some Momentum', () => {
        expect(getHelmCardProblem({ type: 'drift' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe('Needs 1 Momentum');
        expect(getHelmCardProblem({ type: 'drift' }, { momentumLevel: 1, flyingSteadyPlatform: false })).toBeNull();
    });

    it('allows Juke only with the 2 Momentum it spends', () => {
        expect(getHelmCardProblem({ type: 'juke' }, { momentumLevel: 1, flyingSteadyPlatform: false })).toBe('Needs 2 Momentum');
        expect(getHelmCardProblem({ type: 'juke' }, { momentumLevel: 2, flyingSteadyPlatform: false })).toBeNull();
    });

    it('allows Pirouette only with the 3 Momentum it spends', () => {
        expect(getHelmCardProblem({ type: 'pirouette' }, { momentumLevel: 2, flyingSteadyPlatform: false })).toBe('Needs 3 Momentum');
        expect(getHelmCardProblem({ type: 'pirouette' }, { momentumLevel: 3, flyingSteadyPlatform: false })).toBeNull();
    });

    it('allows cards that only want Momentum without it, as well as those that never use it', () => {
        expect(getHelmCardProblem({ type: 'punchIt' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBeNull();
        expect(getHelmCardProblem({ type: 'slowAndSteady' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBeNull();
    });

    it('goes by the card as modified', () => {
        expect(getHelmCardProblem({ type: 'juke', modifiers: { momentumCost: -1 } }, { momentumLevel: 1, flyingSteadyPlatform: false })).toBeNull();
    });

    it('allows Snap Roll only while a maneuver is being flown', () => {
        expect(getHelmCardProblem({ type: 'snapRoll' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe('Only during a maneuver');
        expect(getHelmCardProblem({ type: 'snapRoll' }, { momentumLevel: 0, flyingSteadyPlatform: false, maneuvering: false })).toBe('Only during a maneuver');
        expect(getHelmCardProblem({ type: 'snapRoll' }, { momentumLevel: 0, flyingSteadyPlatform: false, maneuvering: true })).toBeNull();
    });

    it('allows Hold Fast only while a Gun Platform maneuver is being flown', () => {
        expect(getHelmCardProblem({ type: 'holdFast' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe('Only during a maneuver it lists');
        expect(getHelmCardProblem({ type: 'holdFast' }, { momentumLevel: 0, flyingSteadyPlatform: true })).toBeNull();
        expect(getHelmCardProblem({ type: 'slowAndSteady' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBeNull();
    });

    it('allows Whip Round only with some Momentum, which it spends', () => {
        expect(getHelmCardProblem({ type: 'whipRound' }, { momentumLevel: 0, flyingSteadyPlatform: false })).toBe('Needs 1 Momentum');
        expect(getHelmCardProblem({ type: 'whipRound' }, { momentumLevel: 1, flyingSteadyPlatform: false })).toBeNull();
    });
});
