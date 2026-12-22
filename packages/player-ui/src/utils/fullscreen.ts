/** The longest that the short side of a phone's screen gets, in CSS pixels. */
const maxPhoneWidth = 600;

/** Stops a phone turning the game sideways. It only works in full screen, and only on Android: anywhere else, RotatePrompt covers it. */
const lockPortrait = async () => {
    // A tablet may be propped up on its side, where the game fits, but would then be sideways.
    if (Math.min(window.screen.width, window.screen.height) > maxPhoneWidth) {
        return;
    }

    try {
        // Not in TypeScript's types, as not every browser has it.
        await (window.screen.orientation as ScreenOrientation & { lock?: (orientation: 'portrait') => Promise<void> }).lock?.('portrait');
    } catch {
        // Not supported here.
    }
};

export const enterFullscreen = async () => {
    // The whole page rather than its body, as that's only part of the window on a computer (see frame.css).
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        try {
            await document.documentElement.requestFullscreen();
        } catch {
            return;
        }

        await lockPortrait();
    }
};

export const exitFullscreen = () => {
    if (document.fullscreenElement) {
        document.exitFullscreen();
    }
};

export const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
        enterFullscreen();
    } else {
        exitFullscreen();
    }
};
