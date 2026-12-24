import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepScreenAwake } from './keepScreenAwake';

const noSleep = vi.hoisted(() => ({ isEnabled: false, enable: vi.fn(), disable: vi.fn() }));

vi.mock('nosleep.js', () => ({
    default: vi.fn(function NoSleep() {
        return noSleep;
    }),
}));

describe('keepScreenAwake', () => {
    let page: EventTarget & { visibilityState: string };

    const start = async (browser: object) => {
        vi.stubGlobal('navigator', browser);
        keepScreenAwake();
        await Promise.resolve();
    };

    const tap = () => page.dispatchEvent(new Event('pointerup'));

    const changeVisibility = (visibilityState: string) => {
        page.visibilityState = visibilityState;
        page.dispatchEvent(new Event('visibilitychange'));
    };

    beforeEach(() => {
        page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
        vi.stubGlobal('document', page);
        noSleep.isEnabled = false;
        noSleep.enable.mockReset().mockImplementation(async () => {
            noSleep.isEnabled = true;
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('tries again on the next tap if it was refused', async () => {
        noSleep.enable.mockRejectedValueOnce(new Error('needs a tap'));
        await start({ wakeLock: {} });
        expect(noSleep.enable).toHaveBeenCalledTimes(1);

        tap();

        expect(noSleep.enable).toHaveBeenCalledTimes(2);
    });

    it('only takes one wake lock, as NoSleep looks after it from then on', async () => {
        await start({ wakeLock: {} });

        tap();
        changeVisibility('hidden');
        changeVisibility('visible');

        expect(noSleep.enable).toHaveBeenCalledTimes(1);
    });

    it('starts the video again when the page is shown again, as the browser may have stopped it', async () => {
        await start({});
        changeVisibility('hidden');
        expect(noSleep.enable).toHaveBeenCalledTimes(1);

        changeVisibility('visible');

        expect(noSleep.enable).toHaveBeenCalledTimes(2);
    });

    it('starts the video again on a tap, in case that was refused', async () => {
        await start({});

        tap();

        expect(noSleep.enable).toHaveBeenCalledTimes(2);
    });
});
