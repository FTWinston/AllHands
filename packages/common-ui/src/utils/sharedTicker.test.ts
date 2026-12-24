import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onSharedTick } from './sharedTicker';

describe('onSharedTick', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('calls everything from one timer, which only runs while there\'s something to call', () => {
        const [first, second] = [vi.fn(), vi.fn()];
        const stopFirst = onSharedTick(first);
        vi.advanceTimersByTime(30);
        const stopSecond = onSharedTick(second);
        expect(vi.getTimerCount()).toBe(1);

        vi.advanceTimersByTime(20);
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledTimes(1);

        stopFirst();
        vi.advanceTimersByTime(50);
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledTimes(2);

        stopSecond();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('starts again after everything has stopped', () => {
        onSharedTick(vi.fn())();

        const update = vi.fn();
        const stop = onSharedTick(update);
        vi.advanceTimersByTime(100);
        expect(update).toHaveBeenCalledTimes(2);
        stop();
    });

    it('copes with things stopping part way through a tick, without missing any of the rest', () => {
        const [stopped, last] = [vi.fn(), vi.fn()];
        const stopBoth = onSharedTick(() => {
            stopBoth();
            stopNext();
        });
        const stopNext = onSharedTick(stopped);
        const stopLast = onSharedTick(last);

        vi.advanceTimersByTime(50);
        expect(stopped).not.toHaveBeenCalled();
        expect(last).toHaveBeenCalledTimes(1);

        // Stopping something again doesn't stop the rest either.
        stopNext();
        vi.advanceTimersByTime(50);
        expect(last).toHaveBeenCalledTimes(2);
        stopLast();
    });
});
