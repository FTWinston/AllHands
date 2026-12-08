import type { Band, Song } from './types/Score';

/*
 * The bands and songs that content registers (see `registerUiContent`), by id.
 * Registering an id again replaces it, which is how Storybook's hot reload swaps in a score that's just been saved.
 */

const bands = new Map<string, Band>();
const songs = new Map<string, Song>();
const listeners = new Set<() => void>();
let version = 0;

export function registerMusic(newBands: Readonly<Record<string, Band>>, newSongs: Readonly<Record<string, Song>>) {
    const entries = [...Object.entries(newBands), ...Object.entries(newSongs)];
    if (!entries.length) {
        return;
    }

    for (const [id, band] of Object.entries(newBands)) {
        bands.set(id, band);
    }
    for (const [id, song] of Object.entries(newSongs)) {
        songs.set(id, song);
    }

    version++;
    for (const listener of listeners) {
        listener();
    }
}

export function getBand(id: string) {
    return bands.get(id) ?? null;
}

export function getSong(id: string) {
    return songs.get(id) ?? null;
}

/** Every band, as [id, band] pairs, in the order they were registered. */
export function getBands() {
    return [...bands.entries()];
}

/** Every song, as [id, song] pairs, in the order they were registered. */
export function getSongs() {
    return [...songs.entries()];
}

/** Listen for bands or songs being registered or replaced; for `useSyncExternalStore`, with `getMusicVersion`. */
export function subscribeToMusic(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** Changes whenever a band or song is registered or replaced. */
export function getMusicVersion() {
    return version;
}
