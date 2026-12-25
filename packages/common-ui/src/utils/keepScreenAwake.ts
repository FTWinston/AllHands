import NoSleep from 'nosleep.js';

/**
 * Keeps the screen from dimming or locking. Returns a function that lets it again.
 * Phones load the game over plain http on the local network, where browsers don't offer the Wake Lock API,
 * so NoSleep falls back to playing a tiny silent video. Playing that needs a user gesture, so it's (re)enabled on taps.
 */
export function keepScreenAwake(): () => void {
    const noSleep = new NoSleep();

    // NoSleep looks after a wake lock itself, and asking for another would lose track of the first.
    // It doesn't notice the browser stopping the video, though, as it may while the phone is locked, and playing one that's already playing does no harm.
    const usesVideo = !('wakeLock' in navigator);

    const enable = () => {
        if (usesVideo || !noSleep.isEnabled) {
            noSleep.enable().catch(() => {
                // Refused, e.g. by battery saver. The screen will just behave as normal, and the next tap tries again.
            });
        }
    };

    const resumeVideo = () => {
        if (usesVideo && document.visibilityState === 'visible') {
            enable();
        }
    };

    enable();
    document.addEventListener('pointerup', enable, { capture: true, passive: true });
    document.addEventListener('visibilitychange', resumeVideo);

    return () => {
        document.removeEventListener('pointerup', enable, { capture: true });
        document.removeEventListener('visibilitychange', resumeVideo);
        noSleep.disable();
    };
}
