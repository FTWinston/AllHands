import type { Band, Song } from './types/Score';

/*
 * The bands and songs that content registers (see `registerUiContent`), by id, and which of them the game plays where.
 * Registering an id again replaces it, which is how Storybook's hot reload swaps in a score that's just been saved.
 */

/** Which band and songs the game plays, by id. Any content can choose; a later choice replaces an earlier one. */
export interface MusicChoices {
    /** The band that plays every song. Defaults to the first registered. */
    readonly band?: string;
    /** The main menu and lobby's song. */
    readonly menu?: string;
    /** Every station's song. */
    readonly station?: string;
    /** Each encounter's song, by encounter id. An encounter that isn't named gets a pool song, picked by its id. */
    readonly encounters?: Readonly<Record<string, string>>;
}

const bands = new Map<string, Band>();
const songs = new Map<string, Song>();
let choices: { band?: string; menu?: string; station?: string; encounters: Record<string, string> } = { encounters: {} };
const listeners = new Set<() => void>();
let version = 0;

export function registerMusic(newBands: Readonly<Record<string, Band>>, newSongs: Readonly<Record<string, Song>>, newChoices: MusicChoices = {}) {
    const entries = [...Object.entries(newBands), ...Object.entries(newSongs), ...Object.entries(newChoices)];
    if (!entries.length) {
        return;
    }

    for (const [id, band] of Object.entries(newBands)) {
        bands.set(id, band);
    }
    for (const [id, song] of Object.entries(newSongs)) {
        songs.set(id, song);
    }
    choices = {
        band: newChoices.band ?? choices.band,
        menu: newChoices.menu ?? choices.menu,
        station: newChoices.station ?? choices.station,
        encounters: { ...choices.encounters, ...newChoices.encounters },
    };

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

/** The songs that encounters naming no song of their own pick from, as [id, song] pairs. */
export function getPoolSongs() {
    return getSongs().filter(([, song]) => song.pool !== false);
}

/** Which band and songs the game plays. */
export function getMusicChoices(): Readonly<typeof choices> {
    return choices;
}

/** The id of the band the game plays: the chosen one, or else the first registered. */
export function getGameBandId() {
    return choices.band ?? getBands()[0]?.[0] ?? null;
}

/** The id of an encounter's song: the one it names, or else a pool song picked by its id, so it's always the same one. */
export function getEncounterSongId(encounterId: string) {
    const named = choices.encounters[encounterId];
    if (named) {
        return named;
    }

    const pool = getPoolSongs();
    if (!pool.length) {
        return null;
    }

    let hash = 0;
    for (const char of encounterId) {
        hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    }
    return pool[hash % pool.length][0];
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
