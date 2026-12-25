import { EventEmitter } from 'events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fitDelay, keepFillingDisplay } from './keepFillingDisplay';
import { ResolutionSetting, trialDuration } from './ResolutionSetting';
import type { DisplayMode } from './displayModes';
import type { Resolution } from 'common-data/types/ResolutionState';
import type { BrowserWindow, Rectangle } from 'electron';

const electron = vi.hoisted(() => ({ screen: {} as object }));
vi.mock('electron', () => electron);

const qhd = { width: 2560, height: 1440 };
const fhd = { width: 1920, height: 1080 };
const hd = { width: 1280, height: 720 };

const getOverlap = (a: Rectangle, b: Rectangle) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** A row of displays, which move up to each other when one of them changes size, as Windows has them do. */
class FakeScreen extends EventEmitter {
    private readonly changed = new Map<number, Resolution>();
    private readonly unplugged = new Set<number>();
    /** How many times a display has changed size. */
    changes = 0;

    constructor(private readonly desktops: Resolution[], private readonly primary: number) {
        super();
    }

    getAllDisplays = () => {
        const sizes = this.desktops.map((desktop, id) => this.unplugged.has(id) ? { width: 0, height: 0 } : this.changed.get(id) ?? desktop);
        const start = -sizes.slice(0, this.primary).reduce((sum, { width }) => sum + width, 0);
        return sizes.map(({ width, height }, id) => ({ id, bounds: { x: start + sizes.slice(0, id).reduce((sum, size) => sum + size.width, 0), y: 0, width, height } })).filter(({ id }) => !this.unplugged.has(id));
    };

    getDisplayMatching = (rectangle: Rectangle) => this.getAllDisplays().reduce((best, display) => getOverlap(display.bounds, rectangle) > getOverlap(best.bounds, rectangle) ? display : best);

    setSize(id: number, size: Resolution | null) {
        if (size) {
            this.changed.set(id, size);
        } else {
            this.changed.delete(id);
        }
        this.changes++;
        this.emit('display-metrics-changed');
    }

    unplug(id: number) {
        this.unplugged.add(id);
        this.emit('display-removed');
    }

    plugIn(id: number) {
        this.unplugged.delete(id);
        this.emit('display-added');
    }

    getSizes = () => this.getAllDisplays().map(({ bounds: { width, height } }) => ({ width, height }));
}

describe('keepFillingDisplay', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    /** A game filling one of the displays, which nothing but this makes fit it. */
    function setUp(desktops: Resolution[], on: number, primary = on) {
        const screen = new FakeScreen(desktops, primary);
        electron.screen = screen;

        let bounds = screen.getAllDisplays()[on].bounds;
        let minimized = false;
        const window = Object.assign(new EventEmitter(), {
            getBounds: () => bounds,
            setBounds: (value: Rectangle) => {
                bounds = value;
                window.emit('move');
            },
            isFullScreen: () => true,
            isFocused: () => true,
            isMinimized: () => minimized,
        });

        const setting = new ResolutionSetting(window as unknown as BrowserWindow, {
            getDisplay: () => String(screen.getDisplayMatching(bounds).id),
            getDesktopMode: display => ({ ...desktops[Number(display)], refreshRate: 60 }),
            getModes: () => [qhd, fhd, hd].map((resolution): DisplayMode => ({ ...resolution, refreshRate: 60 })),
            setMode: (display, mode) => {
                screen.setSize(Number(display), mode);
                return true;
            },
        }, null, () => {}, () => {});
        keepFillingDisplay(window as unknown as BrowserWindow, () => setting.windowSettled());
        const settle = () => vi.advanceTimersByTime(fitDelay * 5);
        settle();

        return { screen, window, setting, settle, setMinimized: (value: boolean) => minimized = value, isFilling: (id: number) => expect(bounds).toEqual(screen.getAllDisplays().find(display => display.id === id)!.bounds) };
    }

    it.each([
        { side: 'on the right', desktops: [qhd, fhd], on: 0 },
        { side: 'on the left', desktops: [fhd, qhd], on: 1 },
        { side: 'on each side', desktops: [fhd, qhd, fhd], on: 1 },
        { side: 'on the right, further from the main one', desktops: [fhd, qhd, fhd], on: 1, primary: 0 },
        { side: 'on each side, and the main one on the right', desktops: [fhd, qhd, fhd], on: 1, primary: 2 },
    ])('stays on the display that is made much smaller, with another $side', ({ desktops, on, primary }) => {
        const { screen, setting, settle, isFilling } = setUp(desktops, on, primary);
        const changed = desktops.map((desktop, id) => id === on ? hd : desktop);

        setting.try(hd);
        settle();
        expect(screen.getSizes()).toEqual(changed);
        isFilling(on);

        setting.keep();
        settle();
        expect(screen.getSizes()).toEqual(changed);
        isFilling(on);

        setting.stop();
        settle();
        expect(screen.getSizes()).toEqual(desktops);
        isFilling(on);
    });

    it('goes back to filling the display after a trial of a much lower resolution', () => {
        const { screen, setting, isFilling, settle } = setUp([qhd, fhd], 0);

        setting.try(hd);
        vi.advanceTimersByTime(trialDuration);
        settle();

        expect(screen.getSizes()).toEqual([qhd, fhd]);
        isFilling(0);
    });

    it.each([
        { name: 'from a little smaller', desktops: [qhd, qhd], kept: fhd },
        { name: 'from much smaller', desktops: [qhd, qhd], kept: hd },
        { name: 'from much smaller, to one that is smaller anyway', desktops: [qhd, fhd], kept: hd },
    ])('follows the window to another display, putting the first one back, $name', ({ desktops, kept }) => {
        const { screen, window, setting, settle, isFilling } = setUp(desktops, 0);
        setting.try(kept);
        setting.keep();
        settle();
        screen.changes = 0;

        window.setBounds(screen.getAllDisplays()[1].bounds);
        settle();

        expect(screen.getSizes()).toEqual([desktops[0], kept]);
        isFilling(1);
        // Once to put the first back, and once for the second.
        expect(screen.changes).toBe(2);
    });

    it('leaves the window on its display if that drops out and comes back, along with the window', () => {
        const { screen, window, settle, isFilling } = setUp([qhd, fhd], 0, 1);
        const { bounds } = screen.getAllDisplays()[0];

        screen.unplug(0);
        window.setBounds(screen.getAllDisplays()[0].bounds);
        settle();
        isFilling(1);

        screen.plugIn(0);
        window.setBounds(bounds);
        settle();
        isFilling(0);
    });

    it('waits for a minimised window to be restored', () => {
        const { screen, window, settle, setMinimized, isFilling } = setUp([qhd, fhd], 0);

        setMinimized(true);
        screen.setSize(0, hd);
        settle();
        expect(window.getBounds()).toMatchObject(qhd);

        setMinimized(false);
        window.emit('restore');
        settle();
        isFilling(0);
    });

    it('leaves fitting the window to the operating system if that does it, but still says when it has settled', () => {
        const screen = new FakeScreen([qhd], 0);
        electron.screen = screen;
        const setBounds = vi.fn();
        const onSettled = vi.fn();
        // As it is beside a Mac's camera, which the window leaves uncovered.
        const window = Object.assign(new EventEmitter(), { getBounds: () => ({ x: 0, y: 40, width: 2560, height: 1400 }), setBounds, isFullScreen: () => true, isMinimized: () => false });
        keepFillingDisplay(window as unknown as BrowserWindow, onSettled, { fitsByItself: true });

        screen.setSize(0, fhd);
        vi.advanceTimersByTime(fitDelay);

        expect(onSettled).toHaveBeenCalledOnce();
        expect(setBounds).not.toHaveBeenCalled();
    });

    it('stops listening once the window has closed', () => {
        const { screen, window } = setUp([qhd], 0);

        window.emit('closed');

        expect(screen.eventNames()).toEqual([]);
    });
});
