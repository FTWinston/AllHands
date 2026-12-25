import { EventEmitter } from 'events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DisplayChange } from './macDisplayChanger';
import type { macDisplays as MacDisplays } from './macDisplays';

const desktop = { width: 2940, height: 1912, refreshRate: 60 };
const lower = { width: 1470, height: 956, refreshRate: 60 };

/** Stands in for the process that changes the display, which only does so when it's told to answer. */
class FakeChanger extends EventEmitter {
    readonly requests: DisplayChange[] = [];
    postMessage = (request: DisplayChange) => this.requests.push(request);

    answer(worked = true) {
        const request = this.requests.shift()!;
        if (worked) {
            current = request.mode ?? desktop;
        }
        this.emit('message', { ...request, worked });
    }

    /** Ends it, as the real one also does if it crashes. */
    kill() {
        current = desktop;
        this.emit('exit', 0);
    }
}

let current = desktop;
let changers: FakeChanger[] = [];

vi.mock('electron', () => ({
    screen: {},
    utilityProcess: {
        fork: () => {
            const changer = new FakeChanger();
            changers.push(changer);
            return changer;
        },
    },
}));
vi.mock('./coreGraphics', () => ({ getCurrentMode: () => current, getModes: () => [desktop, lower] }));

describe('macDisplays', () => {
    let macDisplays: typeof MacDisplays;

    beforeEach(async () => {
        current = desktop;
        changers = [];
        vi.resetModules();
        ({ macDisplays } = await import('./macDisplays.js'));
    });

    it('knows what the desktop has while a display is changed', () => {
        macDisplays.setMode('1', lower);
        expect(macDisplays.getDesktopMode('1')).toEqual(desktop);
        changers[0].answer();
        expect(current).toEqual(lower);
        expect(macDisplays.getDesktopMode('1')).toEqual(desktop);
    });

    it('still knows that until the display has been put back, and then lets the desktop change', () => {
        macDisplays.setMode('1', lower);
        changers[0].answer();
        macDisplays.setMode('1', null);
        expect(macDisplays.getDesktopMode('1')).toEqual(desktop);
        changers[0].answer();
        current = lower;
        expect(macDisplays.getDesktopMode('1')).toEqual(lower);
    });

    it('still knows that when a display is changed again before it has been put back', () => {
        macDisplays.setMode('1', lower);
        changers[0].answer();
        macDisplays.setMode('1', null);
        macDisplays.setMode('1', lower);
        changers[0].answer();
        changers[0].answer();
        expect(macDisplays.getDesktopMode('1')).toEqual(desktop);
    });

    it('uses one process for every change, and another if that ends', () => {
        macDisplays.setMode('1', lower);
        macDisplays.setMode('2', lower);
        expect(changers).toHaveLength(1);
        changers[0].kill();
        macDisplays.setMode('1', lower);
        expect(changers).toHaveLength(2);
        expect(macDisplays.getDesktopMode('1')).toEqual(desktop);
    });

    it('ends the process if it can\'t put a display back, as that does', () => {
        const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
        macDisplays.setMode('1', lower);
        changers[0].answer();
        macDisplays.setMode('1', null);
        changers[0].answer(false);
        expect(current).toEqual(desktop);
        expect(logError).toHaveBeenCalledWith('Couldn\'t put display 1 back to its own resolution');
        logError.mockRestore();
    });

    it('logs a change that didn\'t work', () => {
        const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
        macDisplays.setMode('1', lower);
        changers[0].answer(false);
        expect(logError).toHaveBeenCalledWith('Couldn\'t change display 1 to 1470x956');
        logError.mockRestore();
    });
});
