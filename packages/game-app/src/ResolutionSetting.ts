import { chooseMode, getAvailableResolutions, isSameResolution, type DisplayMode } from './displayModes';
import type { Resolution, ResolutionState } from 'common-data/types/ResolutionState';
import type { BrowserWindow } from 'electron';

/** The operating system's side of changing a display's resolution. */
export interface Displays {
    /** Which display a window is mostly on. That can be the wrong one just after a display changes, until the window has been made to fit it again. */
    getDisplay(window: BrowserWindow): string;
    /** What a display uses when nothing has changed it. */
    getDesktopMode(display: string): DisplayMode;
    getModes(display: string): DisplayMode[];
    /** Changes a display, or with null, puts it back to how the desktop has it. Returns whether that worked. */
    setMode(display: string, mode: DisplayMode | null): boolean;
}

/** How long a resolution is tried for. If it can't be seen, nobody can say so, so it goes back unless they say to keep it. */
export const trialDuration = 15_000;

/** How long to wait before changing the display as the player goes to another program or comes back, as focus can be lost for just a moment. */
export const settleDelay = 250;

/**
 * Has the display use the resolution that the player chose, for as long as the game is filling it and is what they're using.
 * Everything's drawn at the display's resolution, so a lower one is far less work for a computer with a sharp display but slow graphics.
 */
export class ResolutionSetting {
    private trial: { display: string; resolution: Resolution; endsAt: number; timeout: ReturnType<typeof setTimeout> } | null = null;
    /** The display that's been changed, if one has. The game is taken to be on it for as long as it is, unless `windowSettled` finds otherwise. */
    private changed: { display: string; resolution: Resolution } | null = null;
    private settling: ReturnType<typeof setTimeout> | undefined;
    private stopped = false;

    constructor(
        private readonly window: BrowserWindow,
        private readonly displays: Displays,
        /** Null for the desktop's own. */
        private chosen: Resolution | null,
        private readonly save: (chosen: Resolution | null) => void,
        private readonly onChange: (state: ResolutionState) => void
    ) {
        const settle = () => {
            clearTimeout(this.settling);
            if (this.stopped) {
                // The window could have gone by the time this settled.
                return;
            }
            this.settling = setTimeout(() => this.refresh(), settleDelay);
        };

        window.on('focus', settle);
        window.on('blur', settle);
        window.on('minimize', settle);
        window.on('restore', settle);
        window.on('enter-full-screen', settle);
        window.on('leave-full-screen', settle);
        window.on('close', () => this.stop());

        settle();
    }

    /** Tell this whenever the window may have moved to another display, or a display has changed, once the window has been made to fit the one it's on. */
    windowSettled() {
        if (this.stopped) {
            return;
        }

        const display = this.getDisplay();
        const windowDisplay = this.displays.getDisplay(this.window);

        if (this.trial && this.trial.display !== windowDisplay) {
            // It was only ever being tried on the other one.
            this.endTrial();
        }

        if (this.changed && display !== windowDisplay && this.restoreDisplay()) {
            // That can have moved the display that the window's on now out from under it, so wait to be told that it has settled again.
            return;
        }

        this.refresh();
    }

    getState(): ResolutionState {
        const { desktop, available } = this.getOptions(this.getDisplay());

        return {
            desktop,
            available,
            // What was chosen might have been for another display.
            chosen: available.find(resolution => this.chosen && isSameResolution(resolution, this.chosen)) ?? null,
            trial: this.trial && { resolution: this.trial.resolution, endsAt: this.trial.endsAt },
            isFullscreen: this.window.isFullScreen(),
        };
    }

    /** Changes to a resolution to see how it looks. It's only kept if `keep` is called in time, unless it's the desktop's own, which is always safe. Returns whether the display could use it. */
    try(resolution: Resolution): boolean {
        const display = this.getDisplay();
        const { desktop, available } = this.getOptions(display);

        if (isSameResolution(resolution, desktop)) {
            this.endTrial();
            this.choose(null);
            return true;
        }

        if (!this.isInUse() || !available.some(other => isSameResolution(other, resolution))) {
            return false;
        }

        if (!this.trial && this.changed && isSameResolution(this.changed.resolution, resolution)) {
            // It's already in use, and was kept.
            return true;
        }

        this.endTrial();
        this.trial = { display, resolution, endsAt: Date.now() + trialDuration, timeout: setTimeout(() => this.undo(), trialDuration) };

        if (!this.updateDisplay()) {
            this.undo();
            return false;
        }

        this.notify();
        return true;
    }

    /** Keeps the resolution that's being tried. */
    keep() {
        if (this.trial) {
            const { resolution } = this.trial;
            this.endTrial();
            this.choose(resolution);
        }
    }

    /** Goes back to the resolution from before the one that's being tried. */
    undo() {
        this.endTrial();
        this.refresh();
    }

    /** Puts the display back, for good. */
    stop() {
        this.stopped = true;
        clearTimeout(this.settling);
        this.endTrial();
        this.updateDisplay();
    }

    private getDisplay(): string {
        if (this.changed && this.displays.getModes(this.changed.display).length === 0) {
            // It's been unplugged, so there's nothing to put back.
            this.changed = null;
        }

        return this.changed?.display ?? this.displays.getDisplay(this.window);
    }

    private getOptions(display: string) {
        const desktop = this.displays.getDesktopMode(display);
        const modes = this.displays.getModes(display);
        return { desktop: { width: desktop.width, height: desktop.height }, available: getAvailableResolutions(modes, desktop) };
    }

    /** Whether the game is filling the display, and is the program that's being used. */
    private isInUse() {
        return !this.stopped && this.window.isFullScreen() && this.window.isFocused() && !this.window.isMinimized();
    }

    private choose(resolution: Resolution | null) {
        this.chosen = resolution;
        this.save(resolution);
        this.refresh();
    }

    private endTrial() {
        clearTimeout(this.trial?.timeout);
        this.trial = null;
    }

    private refresh() {
        if (!this.updateDisplay() && this.changed) {
            // Whatever it has now isn't what the player asked for, and might be what they couldn't see, so have what's sure to work.
            this.restoreDisplay();
        }

        this.notify();
    }

    private notify() {
        if (!this.stopped) {
            this.onChange(this.getState());
        }
    }

    /** Changes the display to what it should have now, or puts it back. Returns false if it wouldn't change. */
    private updateDisplay(): boolean {
        const display = this.getDisplay();
        const resolution = this.isInUse() ? this.trial?.resolution ?? this.chosen : null;
        const mode = resolution && this.getChangedMode(display, resolution);

        if (!mode) {
            return this.restoreDisplay();
        }

        if (this.changed && isSameResolution(this.changed.resolution, mode)) {
            return true;
        }

        if (!this.displays.setMode(display, mode)) {
            return false;
        }

        this.changed = { display, resolution: mode };
        return true;
    }

    /** Puts back the display that's been changed, if one has. If it won't go back, that's still remembered, so that it's tried again the next time anything happens. */
    private restoreDisplay(): boolean {
        if (this.changed && !this.displays.setMode(this.changed.display, null)) {
            console.error(`Couldn't put ${this.changed.display} back to its own resolution`);
            return false;
        }

        this.changed = null;
        return true;
    }

    /** How to drive a display at a resolution, or nothing if that's what the desktop has anyway, or isn't one that the player could choose for this display. What they chose could have been for another. */
    private getChangedMode(display: string, resolution: Resolution) {
        const desktop = this.displays.getDesktopMode(display);
        const modes = this.displays.getModes(display);
        const isOffered = getAvailableResolutions(modes, desktop).some(other => isSameResolution(other, resolution));
        return isOffered && !isSameResolution(desktop, resolution) ? chooseMode(modes, resolution, desktop) : undefined;
    }
}
