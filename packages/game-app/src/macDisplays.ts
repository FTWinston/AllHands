import path from 'path';
import { screen, utilityProcess, type UtilityProcess } from 'electron';
import { getCurrentMode, getModes } from './coreGraphics';
import type { DisplayMode } from './displayModes';
import type { DisplayChange, DisplayChangeResult } from './macDisplayChanger';
import type { Displays } from './ResolutionSetting';

/** What changes the displays, as this process can't. It's only started once there's something to change. */
let changer: UtilityProcess | undefined;

/** How each display that's been changed was before that, for as long as it could still be different, and how many changes to it haven't been answered. */
const changed = new Map<string, { desktopMode: DisplayMode; waiting: number }>();

function startChanger() {
    const started = utilityProcess.fork(path.join(__dirname, 'macDisplayChanger.js'), [], { serviceName: 'All Hands Display' });

    started.on('message', ({ display, mode, worked }: DisplayChangeResult) => {
        if (!worked) {
            console.error(mode ? `Couldn't change display ${display} to ${mode.width}x${mode.height}` : `Couldn't put display ${display} back to its own resolution`);
        }

        if (!worked && !mode) {
            // Ending it has macOS put back everything that it changed.
            started.kill();
        }

        const change = changed.get(display);
        if (change && --change.waiting === 0 && !mode) {
            changed.delete(display);
        }
    });

    started.on('exit', () => {
        // macOS has put back everything that it changed.
        changer = undefined;
        changed.clear();
    });

    return started;
}

/** The displays, as macOS has them. */
export const macDisplays: Displays = {
    getDisplay: window => String(screen.getDisplayMatching(window.getBounds()).id),

    getDesktopMode: display => changed.get(display)?.desktopMode ?? getCurrentMode(display),

    getModes,

    // This doesn't wait to hear whether it worked, but only ever asks for what macOS says the display can do.
    setMode: (display, mode) => {
        const change = changed.get(display) ?? { desktopMode: getCurrentMode(display), waiting: 0 };
        change.waiting++;
        changed.set(display, change);

        changer ??= startChanger();
        const request: DisplayChange = { display, mode };
        changer.postMessage(request);
        return true;
    },
};
