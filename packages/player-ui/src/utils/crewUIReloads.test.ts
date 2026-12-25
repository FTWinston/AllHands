import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetReloads, getReloadDelay, maxReloads, minReloadInterval, reloadForCrewUI } from './crewUIReloads';

describe('reloading to fetch the in-game UI again', () => {
    const reload = vi.fn();

    beforeEach(() => {
        vi.useFakeTimers();
        const stored = new Map<string, string>();
        vi.stubGlobal('sessionStorage', {
            getItem: (key: string) => stored.get(key) ?? null,
            setItem: (key: string, value: string) => stored.set(key, value),
            removeItem: (key: string) => stored.delete(key),
        });
        vi.stubGlobal('window', { location: { reload } });
        reload.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('is done straight away the first time', () => {
        expect(getReloadDelay()).toBe(0);

        reloadForCrewUI();

        expect(reload).toHaveBeenCalledOnce();
    });

    it('waits a while if the last one was only just now', () => {
        reloadForCrewUI();
        vi.advanceTimersByTime(1000);

        expect(getReloadDelay()).toBe(minReloadInterval - 1000);

        vi.advanceTimersByTime(minReloadInterval);

        expect(getReloadDelay()).toBe(0);
    });

    it('is given up on after a few, as they aren\'t helping', () => {
        for (let i = 0; i < maxReloads; i++) {
            expect(getReloadDelay()).not.toBeNull();
            reloadForCrewUI();
            vi.advanceTimersByTime(minReloadInterval);
        }

        expect(getReloadDelay()).toBeNull();
    });

    it('starts afresh once it has been fetched', () => {
        for (let i = 0; i < maxReloads; i++) {
            reloadForCrewUI();
        }

        forgetReloads();

        expect(getReloadDelay()).toBe(0);
    });
});
