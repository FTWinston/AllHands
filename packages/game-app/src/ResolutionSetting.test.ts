import { EventEmitter } from 'events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isSameResolution, type DisplayMode } from './displayModes';
import { ResolutionSetting, settleDelay, trialDuration, type Displays } from './ResolutionSetting';
import type { Resolution, ResolutionState } from 'common-data/types/ResolutionState';
import type { BrowserWindow } from 'electron';

const uhd = { width: 3840, height: 2160 };
const qhd = { width: 2560, height: 1440 };
const fhd = { width: 1920, height: 1080 };
/** A laptop's shape, which none of the others are. */
const wuxga = { width: 1920, height: 1200 };

class FakeWindow extends EventEmitter {
    display = 'tv';
    fullscreen = true;
    focused = true;
    minimized = false;
    isFullScreen = () => this.fullscreen;
    isFocused = () => this.focused;
    isMinimized = () => this.minimized;

    /** Changes something about the window, and gives it time to settle. */
    change(event: string, changes: Partial<Pick<FakeWindow, 'display' | 'fullscreen' | 'focused' | 'minimized'>>) {
        Object.assign(this, changes);
        this.emit(event);
        vi.advanceTimersByTime(settleDelay);
    }
}

describe('ResolutionSetting', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    function setUp(chosen: Resolution | null = null) {
        const window = new FakeWindow();
        const desktops: Record<string, Resolution> = { tv: uhd, monitor: qhd, laptop: wuxga };
        const modes: Record<string, Resolution[]> = { tv: [uhd, qhd, fhd], monitor: [uhd, qhd, fhd], laptop: [wuxga, fhd] };
        /** What each display has now, apart from those that have what the desktop does. */
        const changed = new Map<string, DisplayMode>();
        const setMode = vi.fn((display: string, mode: DisplayMode | null) => {
            if (mode) {
                changed.set(display, mode);
            } else {
                changed.delete(display);
            }
            return true;
        });
        const displays: Displays = {
            getDisplay: () => window.display,
            getDesktopMode: display => ({ ...desktops[display], refreshRate: 60 }),
            getModes: display => modes[display].map(resolution => ({ ...resolution, refreshRate: 60 })),
            setMode,
        };
        const save = vi.fn();
        const onChange = vi.fn<(state: ResolutionState) => void>();
        const setting = new ResolutionSetting(window as unknown as BrowserWindow, displays, chosen, save, onChange);
        vi.advanceTimersByTime(settleDelay);

        const getShown = (display = window.display) => {
            const { width, height } = changed.get(display) ?? desktops[display];
            return { width, height };
        };

        const unplug = (display: string) => {
            modes[display] = [];
        };

        return { window, setting, setMode, save, onChange, getShown, unplug };
    }

    it('leaves the display alone until something is chosen', () => {
        const { window, setting, setMode } = setUp();

        window.change('blur', { focused: false });
        window.change('focus', { focused: true });
        window.emit('close');

        expect(setMode).not.toHaveBeenCalled();
        expect(setting.getState()).toEqual({ desktop: uhd, available: [uhd, qhd, fhd], chosen: null, trial: null, isFullscreen: true });
    });

    it('uses what was chosen last time', () => {
        expect(setUp(fhd).getShown()).toEqual(fhd);
    });

    it('tries a resolution, and only saves it once it is kept', () => {
        const { setting, save, onChange, getShown } = setUp();

        expect(setting.try(fhd)).toBe(true);
        expect(getShown()).toEqual(fhd);
        expect(save).not.toHaveBeenCalled();
        expect(onChange.mock.lastCall![0]).toMatchObject({ chosen: null, trial: { resolution: fhd, endsAt: Date.now() + trialDuration } });

        setting.keep();
        expect(save).toHaveBeenCalledExactlyOnceWith(fhd);
        expect(onChange.mock.lastCall![0]).toMatchObject({ chosen: fhd, trial: null });

        vi.advanceTimersByTime(trialDuration * 2);
        expect(getShown()).toEqual(fhd);
    });

    it.each([
        { reason: 'nobody says to keep it', end: () => vi.advanceTimersByTime(trialDuration) },
        { reason: 'the player goes back', end: (setting: ResolutionSetting) => setting.undo() },
    ])('goes back to the last one if $reason', ({ end }) => {
        const { setting, save, onChange, getShown } = setUp(qhd);

        setting.try(fhd);
        end(setting);

        expect(getShown()).toEqual(qhd);
        expect(save).not.toHaveBeenCalled();
        expect(onChange.mock.lastCall![0]).toMatchObject({ chosen: qhd, trial: null });

        // It's too late now.
        setting.keep();
        expect(getShown()).toEqual(qhd);
        expect(save).not.toHaveBeenCalled();
    });

    it('gives each one that is tried its full time', () => {
        const { setting, getShown } = setUp();

        setting.try(fhd);
        vi.advanceTimersByTime(trialDuration - 1000);
        setting.try(qhd);
        vi.advanceTimersByTime(trialDuration - 1000);
        expect(getShown()).toEqual(qhd);

        vi.advanceTimersByTime(1000);
        expect(getShown()).toEqual(uhd);
    });

    it('goes back to the desktop\'s own without having to be told to keep it', () => {
        const { setting, save, getShown } = setUp(fhd);

        expect(setting.try(uhd)).toBe(true);
        expect(getShown()).toEqual(uhd);
        expect(save).toHaveBeenCalledExactlyOnceWith(null);
        expect(setting.getState()).toMatchObject({ chosen: null, trial: null });
    });

    it('goes back if the display refuses', () => {
        const { setting, setMode, getShown } = setUp(qhd);
        setMode.mockReturnValueOnce(false);

        expect(setting.try(fhd)).toBe(false);
        expect(getShown()).toEqual(qhd);
        expect(setting.getState()).toMatchObject({ chosen: qhd, trial: null });
    });

    it('does not try one that the display does not have, or while the game is not filling it', () => {
        const { window, setting, setMode } = setUp();

        expect(setting.try({ width: 1000, height: 500 })).toBe(false);
        window.change('leave-full-screen', { fullscreen: false });
        expect(setting.try(fhd)).toBe(false);
        expect(setMode).not.toHaveBeenCalled();
    });

    it.each([
        { situation: 'the player is using another program', left: { event: 'blur', changes: { focused: false } }, back: { event: 'focus', changes: { focused: true } } },
        { situation: 'it is minimised', left: { event: 'minimize', changes: { minimized: true } }, back: { event: 'restore', changes: { minimized: false } } },
        { situation: 'it is in a window', left: { event: 'leave-full-screen', changes: { fullscreen: false } }, back: { event: 'enter-full-screen', changes: { fullscreen: true } } },
    ])('gives the desktop its own resolution back while $situation', ({ left, back }) => {
        const { window, getShown } = setUp(fhd);

        window.change(left.event, left.changes);
        expect(getShown()).toEqual(uhd);

        window.change(back.event, back.changes);
        expect(getShown()).toEqual(fhd);
    });

    it('does not change the display if focus is only lost for a moment', () => {
        const { window, setMode } = setUp(fhd);
        setMode.mockClear();

        window.focused = false;
        window.emit('blur');
        vi.advanceTimersByTime(settleDelay - 1);
        window.change('focus', { focused: true });

        expect(setMode).not.toHaveBeenCalled();
    });

    it('goes back to the last one after a trial ends while the player is using another program', () => {
        const { window, setting, getShown } = setUp(qhd);

        setting.try(fhd);
        window.change('blur', { focused: false });
        vi.advanceTimersByTime(trialDuration);
        expect(getShown()).toEqual(uhd);

        window.change('focus', { focused: true });
        expect(getShown()).toEqual(qhd);
    });

    it('puts the display back as the window closes, for good', () => {
        const { window, setting, getShown, onChange } = setUp(qhd);
        setting.try(fhd);
        onChange.mockClear();

        window.emit('close');
        expect(getShown()).toEqual(uhd);

        window.change('focus', { focused: true });
        vi.advanceTimersByTime(trialDuration);
        expect(getShown()).toEqual(uhd);
        // Its page has gone.
        expect(onChange).not.toHaveBeenCalled();
    });

    it('only changes the display that the window is on', () => {
        const { window, setting, getShown } = setUp(qhd);
        expect(getShown('tv')).toEqual(qhd);

        // It's what this one has anyway.
        window.display = 'monitor';
        setting.windowSettled();
        setting.windowSettled();
        expect(getShown('tv')).toEqual(uhd);
        expect(getShown('monitor')).toEqual(qhd);
        expect(isSameResolution(setting.getState().desktop, qhd)).toBe(true);

        window.display = 'tv';
        setting.windowSettled();
        expect(getShown('tv')).toEqual(qhd);
    });

    it.each([
        { reason: 'the window moves to another display', end: () => {} },
        { reason: 'its display is unplugged', end: (unplug: (display: string) => void) => unplug('tv') },
    ])('ends a trial if $reason', ({ end }) => {
        const { window, setting, setMode, save, getShown, unplug } = setUp();
        setting.try(fhd);

        end(unplug);
        window.display = 'monitor';
        setting.windowSettled();
        setting.windowSettled();

        expect(setting.getState().trial).toBeNull();
        expect(getShown('monitor')).toEqual(qhd);
        expect(setMode).not.toHaveBeenCalledWith('monitor', expect.anything());

        setting.keep();
        expect(save).not.toHaveBeenCalled();
    });

    it('never asks about a window that has closed', () => {
        const { window, setting } = setUp(fhd);
        window.emit('close');
        Object.defineProperty(window, 'display', {
            get: () => {
                throw new Error('Object has been destroyed');
            },
        });

        window.change('blur', { focused: false });
        setting.windowSettled();
    });

    it('goes by the display that it changed until the window has settled, as the window can be mostly on another in the meantime', () => {
        const { window, setting, setMode, onChange, getShown } = setUp();
        setMode.mockImplementationOnce((display, mode) => {
            window.display = 'monitor';
            return setMode.getMockImplementation()!(display, mode);
        });

        setting.try(fhd);
        expect(onChange.mock.lastCall![0]).toMatchObject({ desktop: uhd, trial: { resolution: fhd } });
        setting.keep();

        expect(getShown('tv')).toEqual(fhd);
        expect(getShown('monitor')).toEqual(qhd);
    });

    it.each([
        { problem: 'is another shape', chosen: fhd, display: 'laptop', own: wuxga },
        { problem: 'has a lower one of its own', chosen: uhd, display: 'monitor', own: qhd },
    ])('leaves a display alone that $problem, as what was chosen would not be offered for it', ({ chosen, display, own }) => {
        const { window, setting, setMode, getShown } = setUp(chosen);
        setMode.mockClear();

        window.display = display;
        setting.windowSettled();

        expect(getShown(display)).toEqual(own);
        expect(setting.getState().chosen).toBeNull();
        expect(setMode.mock.calls.filter(([changed]) => changed === display)).toEqual([]);
    });

    it('goes on trying to put the display back if it will not go', () => {
        const { window, setting, setMode, getShown } = setUp();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        setting.try(fhd);

        setMode.mockReturnValue(false);
        vi.advanceTimersByTime(trialDuration);
        expect(getShown()).toEqual(fhd);

        setMode.mockReset();
        window.change('blur', { focused: false });
        expect(getShown()).toEqual(uhd);
    });

    it('goes back to the desktop\'s own if a trial can\'t go back to the one before it', () => {
        const { setting, setMode, getShown } = setUp(qhd);
        setting.try(fhd);

        setMode.mockReturnValueOnce(false);
        setting.undo();

        expect(getShown()).toEqual(uhd);
    });

    it('carries on with another display if the one it changed is unplugged', () => {
        const { window, setting, setMode, getShown, unplug } = setUp(fhd);
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
        setMode.mockClear();

        unplug('tv');
        window.display = 'monitor';
        setting.windowSettled();

        expect(getShown('monitor')).toEqual(fhd);
        expect(setMode.mock.calls.map(([display]) => display)).toEqual(['monitor']);
        expect(logged).not.toHaveBeenCalled();
    });

    it('does not ask again about the one that is already in use', () => {
        const { setting } = setUp(fhd);

        expect(setting.try(fhd)).toBe(true);
        expect(setting.getState()).toMatchObject({ chosen: fhd, trial: null });
    });
});
