import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createViewFreezer } from './createViewFreezer';

describe('createViewFreezer', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const at = (x: number, y = 0) => ({ x, y });

    it('follows the position when it\'s never been frozen', () => {
        const getView = createViewFreezer();
        expect(getView(false, at(1))).toEqual(at(1));
        expect(getView(false, at(2, 3))).toEqual(at(2, 3));
    });

    it('stays where it was frozen, however far the position moves', () => {
        const getView = createViewFreezer();
        getView(false, at(1));
        expect(getView(true, at(2))).toEqual(at(2));
        expect(getView(true, at(3))).toEqual(at(2));
        expect(getView(true, at(300))).toEqual(at(2));
    });

    it('catches up in one go if it\'s left too far behind, then stays frozen there', () => {
        const getView = createViewFreezer();
        getView(true, at(0), 5);
        expect(getView(true, at(5), 5)).toEqual(at(0));
        expect(getView(true, at(6), 5)).toEqual(at(6));
        expect(getView(true, at(10), 5)).toEqual(at(6));
    });

    it('moves smoothly back to the position once it\'s no longer frozen, slowing down as it gets there', () => {
        const getView = createViewFreezer();
        getView(true, at(0));

        // It starts from where it was, not with a jump.
        expect(getView(false, at(8))).toEqual(at(0));

        vi.advanceTimersByTime(1000);
        expect(getView(false, at(8, 16))).toEqual(at(7, 14));

        // The position carries on moving meanwhile.
        vi.advanceTimersByTime(999);
        expect(getView(false, at(20)).x).toBeCloseTo(20);

        vi.advanceTimersByTime(1);
        expect(getView(false, at(21))).toEqual(at(21));
        expect(getView(false, at(22))).toEqual(at(22));
    });

    it('can be frozen again while it\'s still moving back', () => {
        const getView = createViewFreezer();
        getView(true, at(0));
        getView(false, at(8));
        vi.advanceTimersByTime(500);

        expect(getView(true, at(9))).toEqual(at(9));
        vi.advanceTimersByTime(5000);
        expect(getView(true, at(12))).toEqual(at(9));

        expect(getView(false, at(12))).toEqual(at(9));
        vi.advanceTimersByTime(2000);
        expect(getView(false, at(12))).toEqual(at(12));
    });
});
