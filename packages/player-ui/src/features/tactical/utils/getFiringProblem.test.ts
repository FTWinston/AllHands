import { FiringState } from 'common-data/features/space/types/FiringState';
import { describe, expect, it } from 'vitest';
import { getFiringProblem } from './getFiringProblem';

describe('getFiringProblem', () => {
    it('has none for a weapon that can fire', () => {
        expect(getFiringProblem(FiringState.CanFire, false, false)).toBeNull();
    });

    it('says why any other can\'t', () => {
        expect(getFiringProblem(FiringState.NotCharged, false, false)).toBe('Not charged');
        expect(getFiringProblem(FiringState.RangeTooFar, false, false)).toBe('Out of range');
    });

    it('says that one that has been fired is aiming, wherever the target on screen is', () => {
        expect(getFiringProblem(FiringState.CanFire, false, true)).toBe('Already aiming');
        expect(getFiringProblem(FiringState.RangeTooFar, false, true)).toBe('Already aiming');
    });

    it('puts holding fire first', () => {
        expect(getFiringProblem(FiringState.CanFire, true, false)).toBe('Weapons are holding fire');
        expect(getFiringProblem(FiringState.NotCharged, true, false)).toBe('Weapons are holding fire');
    });
});
