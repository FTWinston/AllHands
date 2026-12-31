import { FiringState } from 'common-data/features/space/types/FiringState';
import { describe, expect, it } from 'vitest';
import { getFiringProblem } from './getFiringProblem';

describe('getFiringProblem', () => {
    it('has none for a weapon that can fire', () => {
        expect(getFiringProblem(FiringState.CanFire, false)).toBeNull();
    });

    it('says why any other can\'t', () => {
        expect(getFiringProblem(FiringState.NotCharged, false)).toBe('Not charged');
        expect(getFiringProblem(FiringState.RangeTooFar, false)).toBe('Out of range');
        expect(getFiringProblem(FiringState.Aiming, false)).toBe('Still aiming');
    });

    it('puts holding fire first', () => {
        expect(getFiringProblem(FiringState.CanFire, true)).toBe('Weapons are holding fire');
        expect(getFiringProblem(FiringState.NotCharged, true)).toBe('Weapons are holding fire');
    });
});
