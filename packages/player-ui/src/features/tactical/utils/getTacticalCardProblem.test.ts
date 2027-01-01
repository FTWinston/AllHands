import { describe, expect, it } from 'vitest';
import { getTacticalCardProblem, hasShotReady, TacticalCardPlayContext } from './getTacticalCardProblem';
import { maxLockLevel } from './lockPips';

const ready: TacticalCardPlayContext = { hasTarget: true, targetLockLevel: 2, lockLevel: 2, holdingFire: false, shotReady: true };

describe('getTacticalCardProblem', () => {
    it('allows every card with a target, Lock and a weapon ready', () => {
        for (const type of ['acquireLock', 'holdFire', 'paintTarget', 'calledShot', 'alphaStrike', 'focusFire', 'laserCannon'] as const) {
            expect(getTacticalCardProblem({ type }, ready)).toBeNull();
        }
    });

    it('needs a target for the cards that build Lock', () => {
        for (const type of ['acquireLock', 'holdFire', 'paintTarget'] as const) {
            expect(getTacticalCardProblem({ type }, { ...ready, hasTarget: false })).toBe('No target');
            // They're how Lock is gained, so don't need any.
            expect(getTacticalCardProblem({ type }, { ...ready, targetLockLevel: 0, lockLevel: 0 })).toBeNull();
        }
    });

    it('refuses more Lock on a target with as much as there can be, but not on another', () => {
        expect(getTacticalCardProblem({ type: 'acquireLock' }, { ...ready, targetLockLevel: maxLockLevel, lockLevel: maxLockLevel })).toBe('Lock is already full');
        expect(getTacticalCardProblem({ type: 'acquireLock' }, { ...ready, targetLockLevel: 0, lockLevel: maxLockLevel })).toBeNull();
    });

    it('needs Lock for the cards that spend it', () => {
        expect(getTacticalCardProblem({ type: 'calledShot' }, { ...ready, lockLevel: 0 })).toBe('Needs 1 Lock');
        expect(getTacticalCardProblem({ type: 'calledShot', modifiers: { lockCost: 1 } }, { ...ready, lockLevel: 1 })).toBe('Needs 2 Lock');
        expect(getTacticalCardProblem({ type: 'alphaStrike' }, { ...ready, lockLevel: 0 })).toBe('Needs 1 Lock');
    });

    it('needs the Lock that\'s spent to be on the ship on screen', () => {
        for (const type of ['calledShot', 'alphaStrike'] as const) {
            expect(getTacticalCardProblem({ type }, { ...ready, targetLockLevel: 0 })).toBe('Lock is on another ship');
        }
    });

    it('needs weapons that can fire for an Alpha Strike', () => {
        expect(getTacticalCardProblem({ type: 'alphaStrike' }, { ...ready, shotReady: false })).toBe('No weapon is ready');
        expect(getTacticalCardProblem({ type: 'alphaStrike' }, { ...ready, holdingFire: true })).toBe('Weapons are holding fire');
    });

    it('refuses Hold Fire while fire is already being held', () => {
        expect(getTacticalCardProblem({ type: 'holdFire' }, { ...ready, holdingFire: true })).toBe('Already holding fire');
    });
});

describe('hasShotReady', () => {
    const slot = { id: 'slot1', modified: false, card: { id: 1, type: 'laserCannon' as const } };

    it('needs a weapon that has been loaded and has a shot left', () => {
        expect(hasShotReady([])).toBe(false);
        expect(hasShotReady([{ ...slot, card: null, charge: 0, hasBeenFullyCharged: false }])).toBe(false);
        expect(hasShotReady([{ ...slot, charge: 6, hasBeenFullyCharged: false }])).toBe(false);
        expect(hasShotReady([{ ...slot, charge: 1, hasBeenFullyCharged: true }])).toBe(false);
        expect(hasShotReady([{ ...slot, charge: 2, hasBeenFullyCharged: true }])).toBe(true);
    });

    it('doesn\'t count a Tractor Beam, which doesn\'t shoot', () => {
        expect(hasShotReady([{ ...slot, card: { id: 1, type: 'tractorBeam' }, charge: 8, hasBeenFullyCharged: true }])).toBe(false);
    });
});
