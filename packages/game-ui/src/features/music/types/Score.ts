import type { Instrument } from './Instrument';

/*
 * The music scores, as written in `scores/`: a band, which every encounter shares, and a song for each encounter.
 * The types check their structure. Pattern grids and chords are compact strings, which `validateScore` reads and checks.
 */

/** One layer of music per ship system. The four crew stations lead; the reactor and the hull sit further back. */
export const layerIds = ['reactor', 'helm', 'tactical', 'science', 'engineer', 'hull'] as const;

export type LayerId = typeof layerIds[number];

/** The crew stations' layers, which card plays boost. */
export const crewLayerIds: readonly LayerId[] = ['helm', 'tactical', 'science', 'engineer'];

/** The sounds a layer can play, both from its instrument's recordings: `sampled` plays its notes, and `drums` its drums. */
export const voiceTypes = ['sampled', 'drums'] as const;

export type VoiceType = typeof voiceTypes[number];

export const drumSounds = ['kick', 'snare', 'hat', 'open', 'tom', 'crash'] as const;

export type DrumSound = typeof drumSounds[number];

/** An intensity a pattern row plays at: 1 to 5 come from power, 6 and 7 from card boosts. */
export type Intensity = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * Which intensities a row plays at: one (`'2'`), a range (`'3-4'`), or that and above (`'5+'`).
 * `'end'` rows play instead of the patterns in the last bar of the outro.
 */
export type IntensityRange = `${Intensity}` | `${Intensity}-${Intensity}` | `${Intensity}+` | 'end';

/** Which of a song's progress stages a row plays in, counted from 0 as the mixer counts them: one (`'2'`), a range (`'1-3'`), or that and after (`'2+'`). */
export type StageRange = `${number}` | `${number}-${number}` | `${number}+`;

/** A beat of the bar, counted `1 1e 1+ 1a 2` … `4a`: one of its 16 steps. */
export type Beat = `${1 | 2 | 3 | 4}${'' | 'e' | '+' | 'a'}`;

/**
 * One row of a layer's patterns.
 *
 * The grid has 16 steps to a bar, between `|` bars; spaces are only for reading. `-` holds the step before, `.` rests.
 * - Digits are notes of the current chord, counted up the key: `1` root, `3` third, `5` fifth, `8` octave, `9` ninth.
 * - Note names, like `B4` or `F#4`, play that note whatever the chord: only the row's own octave moves them, not the layer's.
 * - `M` plays whatever note the melody has at that step.
 * - Drum rows use `o` soft, `x`, and `X` accented hits.
 */
export interface PatternRow {
    readonly levels: IntensityRange;
    /** Only plays in these progress stages, and in the outro if the last stage it reached is one. Defaults to every stage. */
    readonly stages?: StageRange;
    /** Velocity, 0 to 2: 1 is a full note, more pushes harder. Defaults to 0.7. */
    readonly vel?: number;
    /** Octaves up or down from the layer's own. */
    readonly octave?: number;
    /** For `M` notes: play this many notes of the key away from the melody, e.g. -2 for a third below. */
    readonly harmony?: number;
    /** For drums: which drum this row plays. */
    readonly drum?: DrumSound;
    readonly grid: string;
}

/**
 * Above some damage, a layer plays a wrong note on one beat of every bar. Damage only ever changes notes: there are no damage audio effects.
 * - `shift` moves the note (or just one chord note, with `only`) by some semitones; on drums, it retunes the hit.
 * - `add` adds a clashing note, some semitones from the root.
 * - `drop` leaves the note out, `stutter` repeats it quickly, `late` plays it a sixteenth late (a stumble), and `cut` silences the layer for that step.
 */
export type DamageRule = {
    /** The damage, in percent, above which this applies. */
    readonly above: number;
    readonly beat: Beat;
} & (
    | { readonly change: 'shift'; readonly semitones: number; readonly only?: number }
    | { readonly change: 'add'; readonly semitones: number }
    | { readonly change: 'drop' | 'stutter' | 'late' | 'cut' }
);

export interface LayerScore {
    readonly voice: VoiceType;
    /** For `sampled` layers: the recorded instrument that plays. */
    readonly instrument?: Instrument;
    /** Shown in the mixer. Defaults to the layer's id, capitalised. */
    readonly name?: string;
    /** Octaves up or down. */
    readonly octave?: number;
    /** -1 (left) to 1 (right). */
    readonly pan?: number;
    /** How much goes to the reverb, 0 to 1. Defaults to 0.15. */
    readonly reverb?: number;
    /** How much goes to the echo, 0 to 1. */
    readonly echo?: number;
    /** How far each kick drum pushes this layer down, 0 to 1. */
    readonly duck?: number;
    /** The layer's fader. Defaults to 0.9. */
    readonly volume?: number;
    /** Whether this layer's system plays cards, which boost it. Defaults to true. */
    readonly cards?: boolean;
    /**
     * Turns the layer up or down by this many dB at each intensity, 1 to 7,
     * to even out a sound that gets louder as it gets busier (see the Balance check story).
     */
    readonly trim?: readonly [number, number, number, number, number, number, number];
    readonly rows: readonly PatternRow[];
    readonly damage: readonly DamageRule[];
}

/** How intensity builds through an encounter. */
export interface BuildUp {
    /** The intensity ceiling starts at 1 and rises a level every this many bars… */
    readonly build: number;
    /** …up to this. */
    readonly calm: number;
    /** Only this many of the highest layers go above `background` at once; card boosts always do. */
    readonly leaders: number;
    readonly background: number;
    /** How much each event heats the encounter (heat lifts the ceiling, up to 6), and how many seconds heat takes to fade. */
    readonly heat: {
        readonly card: number;
        readonly hit: number;
        readonly shots: number;
        readonly fade: number;
    };
}

/** The layers, patterns, damage rules and build-up that every encounter shares. */
export interface Band {
    readonly kind: 'band';
    readonly name: string;
    readonly buildUp: BuildUp;
    /** How many dB louder each layer gets from intensity 1 to 7, as the balance check measures it. Defaults to 7. */
    readonly dynamics?: number;
    readonly layers: { readonly [K in LayerId]: LayerScore };
}

type NoteLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export type MusicalKey = `${NoteLetter}${'' | '#' | 'b'} ${'major' | 'minor'}`;

/**
 * Some bars of music: a chord per bar, and a melody.
 * Chords must start on a note of the key, which gives them their usual third: `m` makes one minor and a bare letter major, e.g. D major in D minor.
 */
export interface Section {
    /** One chord per bar, e.g. `'Dm Bb F C'`. */
    readonly chords: string;
    /** The tune, in lines of bars (16 steps each): note names like `A4` or `Bb3`, `-` holds, `.` rests. The lines play one after another, and loop. */
    readonly melody?: readonly string[];
}

/** What plays a song's melody: a recorded instrument, which can play each note as a chord for a broader sound. */
export interface MelodyPart {
    readonly instrument: Instrument;
    /** Octaves up or down from the melody as written. */
    readonly octave?: number;
    /** How many of the current chord's notes play under each melody note, the nearest ones below it: 0 (single notes, the default) to 3. */
    readonly chordNotes?: number;
    /**
     * With `chordNotes`: how much harder the melody's own note plays than the chord notes under it, in dB, from 0 (the default) to 12.
     * A harder note is louder and brighter, so the tune stands out from its chords.
     */
    readonly lead?: number;
    /** The melody's fader. Defaults to 0.6. */
    readonly volume?: number;
}

/** An encounter's music: its tempo, key, chords, melodies and outro. It can change the band's build-up, or replace any of its layers. */
export interface Song {
    readonly kind: 'song';
    readonly name: string;
    /** Beats per minute. */
    readonly tempo: number;
    readonly key: MusicalKey;
    /** Whether an encounter that names no song may be given this one. Defaults to true; an encounter's own song, or a station's, sets false. */
    readonly pool?: boolean;
    /** Changes to the band's build-up, for this song. */
    readonly buildUp?: Partial<Omit<BuildUp, 'heat'>> & { readonly heat?: Partial<BuildUp['heat']> };
    /** What plays the melody. Needed if any stage, or the outro, has one. */
    readonly melodyPart?: MelodyPart;
    /** Encounter progress moves through these, picking the chords and melody. */
    readonly stages: readonly Section[];
    /**
     * Plays once, from the bar after the encounter ends. In its last chord's bar, each layer plays its `end` rows instead of its patterns.
     * Its melody plays once rather than looping.
     */
    readonly outro: Section;
    /** Layers that replace the band's own, for this song. */
    readonly layers?: { readonly [K in LayerId]?: LayerScore };
    /** Rows that this song adds to the band's layers (or its own replacements), playing in their sounds: e.g. a rhythm for some of its stages. */
    readonly rows?: { readonly [K in LayerId]?: readonly PatternRow[] };
    /**
     * In these stages, the layer plays only the rows this song adds, leaving out the band's own patterns (but not their `end` rows):
     * e.g. `{ helm: '1' }` gives the helm a figure of the song's own in stage 1, and `{ helm: ['1', '3+'] }` in stage 1 and from stage 3.
     */
    readonly replaceRows?: { readonly [K in LayerId]?: StageRange | readonly StageRange[] };
}

/** Define a band, in `scores/bands/`. */
export function defineBand(band: Omit<Band, 'kind'>): Band {
    return { kind: 'band', ...band };
}

/** Define a song, in `scores/songs/`. */
export function defineSong(song: Omit<Song, 'kind'>): Song {
    return { kind: 'song', ...song };
}
