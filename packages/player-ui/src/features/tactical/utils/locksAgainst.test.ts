import { describe, expect, it } from 'vitest';
import { describeLocksAgainst, getLockAlarm, getLockAlerts } from './locksAgainst';

const targets = ['a', 'b', 'c', 'd'].map(id => ({ id, name: `Raider ${id}` }));

describe('getLockAlerts', () => {
    it('is the nearest target with Lock on either side of the one shown', () => {
        expect(getLockAlerts(targets, 2, { a: 1, b: 2, d: 1 })).toMatchObject({ previousAlert: { index: 1 }, nextAlert: { index: 3 } });
        expect(getLockAlerts(targets, 0, { b: 2, d: 5 })).toMatchObject({ nextAlert: { index: 1 } });
    });

    it('is nothing for the target shown, or for a ship that isn\'t a target', () => {
        expect(getLockAlerts(targets, 1, { b: 3, gone: 1 })).toEqual({});
        expect(getLockAlerts([], -1, { a: 1 })).toEqual({});
    });
});

describe('describeLocksAgainst', () => {
    it('names each target with Lock, by its label if it has one', () => {
        expect(describeLocksAgainst(targets, { a: 1, c: 4 }, { a: 'Alpha' })).toBe('Alpha Raider a has Lock on you, 1 of 5. Raider c has Lock on you, 4 of 5.');
        expect(describeLocksAgainst(targets, {})).toBe('');
    });
});

describe('getLockAlarm', () => {
    it('is for a ship locking on, however much Lock it starts with, and even as another gains more', () => {
        expect(getLockAlarm({}, { a: 1 })).toEqual({ type: 'locked' });
        expect(getLockAlarm({ a: 1 }, { a: 2, b: 2 })).toEqual({ type: 'locked' });
    });

    it('is for Lock going up, with the level it reaches', () => {
        expect(getLockAlarm({ a: 1 }, { a: 3 })).toEqual({ type: 'raised', level: 3 });
        expect(getLockAlarm({ a: 1, b: 3 }, { a: 2, b: 4 })).toEqual({ type: 'raised', level: 4 });
    });

    it('is silent as Lock stays the same, fades or is lost', () => {
        expect(getLockAlarm({ a: 2 }, { a: 2 })).toBeNull();
        expect(getLockAlarm({ a: 2, b: 1 }, { a: 1 })).toBeNull();
    });

    it('is for locking on again, once Lock has been lost', () => {
        expect(getLockAlarm({}, { a: 1 })).toEqual({ type: 'locked' });
    });
});
