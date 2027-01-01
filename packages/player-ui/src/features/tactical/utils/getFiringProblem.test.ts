import { FiringState } from 'common-data/features/space/types/FiringState';
import { describe, expect, it } from 'vitest';
import { getFiringProblem } from './getFiringProblem';

describe('getFiringProblem', () => {
    it('has none for a weapon that can fire', () => {
        expect(getFiringProblem(FiringState.CanFire, false, false, false)).toBeNull();
    });

    it('says why any other can\'t', () => {
        expect(getFiringProblem(FiringState.NotCharged, false, false, false)).toBe('Not charged');
        expect(getFiringProblem(FiringState.RangeTooFar, false, false, false)).toBe('Out of range');
    });

    it('says that one that has been fired is aiming, wherever the target on screen is', () => {
        expect(getFiringProblem(FiringState.CanFire, false, true, false)).toBe('Already aiming');
        expect(getFiringProblem(FiringState.RangeTooFar, false, true, false)).toBe('Already aiming');
    });

    it('says that one that\'s active is already firing, whatever else is true of it', () => {
        expect(getFiringProblem(FiringState.CanFire, false, false, true)).toBe('Already firing');
        expect(getFiringProblem(FiringState.NotCharged, true, false, true)).toBe('Already firing');
    });

    it('puts holding fire first', () => {
        expect(getFiringProblem(FiringState.CanFire, true, false, false)).toBe('Weapons are holding fire');
        expect(getFiringProblem(FiringState.NotCharged, true, false, false)).toBe('Weapons are holding fire');
    });
});
