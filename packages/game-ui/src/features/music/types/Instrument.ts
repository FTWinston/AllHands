import type { DrumSound } from './Score';

/**
 * Recorded notes that a `sampled` layer plays: each note it's asked for is pitched from the nearest recording.
 * Or, for a `drums` layer, recordings of its drums.
 * Recordings are loaded the first time a band that uses them plays.
 */
export interface Instrument {
    readonly kind: 'instrument';
    readonly name: string;
    /** Each recording, by its note (e.g. `C3` or `F#4`): a function that loads it, as a URL. */
    readonly samples?: Readonly<Record<string, () => Promise<string>>>;
    /** For a `drums` layer: a recording for each drum, by its name (e.g. `kick`). A drum row needs its drum's recording. */
    readonly drums?: Readonly<Partial<Record<DrumSound, () => Promise<string>>>>;
    /** Recordings of short notes (e.g. staccato or spiccato), named the same way, played for notes shorter than `shortUnder` seconds. */
    readonly short?: Readonly<Record<string, () => Promise<string>>>;
    /** Notes shorter than this many seconds play the `short` recordings, if there are any. Defaults to 0.4, so eighths and anything quicker. */
    readonly shortUnder?: number;
    /** How many cents sharp a recording is (or flat, if negative), by its note, for any that are out of tune. Applies to `samples` only. */
    readonly tuning?: Readonly<Record<string, number>>;
    /** For sustained instruments: each recording loops from this many seconds in to its end, so a note lasts as long as it's held. Others ring out. */
    readonly loopFrom?: number;
    /**
     * The lowest and highest notes it plays well, e.g. `['C2', 'D4']`, if that's not from its lowest recording to its highest.
     * The conductor keeps the notes of a layer's patterns within this (see `octaveFold`).
     */
    readonly range?: readonly [string, string];
    /** Seconds a held note takes to fade away once it ends. Defaults to 0.25. */
    readonly release?: number;
}

/** Define an instrument, in `scores/instruments/`. */
export function defineInstrument(instrument: Omit<Instrument, 'kind'>): Instrument {
    return { kind: 'instrument', ...instrument };
}

/**
 * Recordings from an `import.meta.glob` of files named for their notes (or drums), with `s` for sharp: `./trumpet/C4.ogg`, `./violins/Fs4.ogg`, `./percussion/kick.ogg`.
 * Import them with `query: '?inline'`, so they load in the Electron app, which can't fetch files.
 */
export function samplesFromFiles(files: Readonly<Record<string, () => Promise<string>>>) {
    return Object.fromEntries(Object.entries(files).map(([file, load]) => {
        const note = file.slice(file.lastIndexOf('/') + 1, file.lastIndexOf('.')).replace(/^([A-G])s/, '$1#');
        return [note, load];
    }));
}
