import { useSyncExternalStore } from 'react';

/*
 * The Music setting: off, or one of 4 volume steps. It's separate from the sound effects toggle; neither turns off the other.
 * The music always stays in the background, so it defaults low.
 */

const storageKey = 'allhands.musicVolume';

/** The highest volume step. 0 is off. */
export const maxMusicVolume = 4;

const defaultMusicVolume = 2;

/** The music's master volume at each step. */
const stepGains = [0, 0.2, 0.35, 0.55, 0.8];

function load() {
    try {
        const stored = Number(localStorage.getItem(storageKey) ?? defaultMusicVolume);
        return Number.isInteger(stored) && stored >= 0 && stored <= maxMusicVolume ? stored : defaultMusicVolume;
    } catch {
        return defaultMusicVolume;
    }
}

let volume = load();
const listeners = new Set<() => void>();

/** The Music setting on this device, from 0 (off) to `maxMusicVolume`. Remembered between sessions. */
export const getMusicVolume = () => volume;

export function setMusicVolume(newVolume: number) {
    volume = Math.max(0, Math.min(maxMusicVolume, Math.round(newVolume)));

    try {
        localStorage.setItem(storageKey, String(volume));
    } catch {
        // Storage can be unavailable, e.g. in private browsing. The setting just won't be remembered.
    }

    for (const listener of listeners) {
        listener();
    }
}

/** Turn the music up a step, going round to off after the loudest. */
export function cycleMusicVolume() {
    setMusicVolume((volume + 1) % (maxMusicVolume + 1));
}

export function subscribeToMusicVolume(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function useMusicVolume() {
    return useSyncExternalStore(subscribeToMusicVolume, getMusicVolume);
}

/** The music player's master volume for a volume step. */
export function musicVolumeGain(step: number) {
    return stepGains[Math.max(0, Math.min(maxMusicVolume, step))];
}
