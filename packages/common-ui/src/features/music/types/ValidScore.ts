import type { Instrument } from './Instrument';
import type { BuildUp, DamageRule, DrumSound, LayerId, VoiceType } from './Score';

/*
 * A band and song put together and checked by `validateScore`, with their grids and chords turned into events: what the conductor plays from.
 */

/** A note or hit in a grid, starting at a step and lasting some steps. */
export interface GridEvent {
    readonly step: number;
    /** A digit, a note name like `B4`, `M`, `o`, `x` or `X`. */
    readonly symbol: string;
    readonly length: number;
}

export interface MelodyNote {
    readonly step: number;
    /** A MIDI note number. */
    readonly pitch: number;
    readonly length: number;
}

export interface Key {
    /** The tonic's pitch class, 0 (C) to 11. */
    readonly tonic: number;
    /** Semitones from the tonic of each of its seven notes. */
    readonly scale: readonly number[];
}

export interface Chord {
    readonly name: string;
    /** Its root's place in the key, 0 to 6. */
    readonly degree: number;
    /** Semitones to move the key's usual third by, to make it major or minor as its name says. */
    readonly thirdShift: number;
}

export interface ValidSection {
    readonly chords: readonly Chord[];
    readonly melody: readonly MelodyNote[];
    /** In steps. Zero if it has no melody. */
    readonly melodyLength: number;
}

export interface ValidRow {
    /** Plays from this intensity… */
    readonly min: number;
    /** …to this one. */
    readonly max: number;
    /** Plays in the outro's last bar, instead of the patterns. */
    readonly end: boolean;
    /** Plays from this progress stage… */
    readonly firstStage: number;
    /** …to this one: Infinity for every stage after the first. */
    readonly lastStage: number;
    readonly velocity: number;
    readonly octave: number;
    readonly harmony: number;
    /** For rows that play chords: the chord notes that a hit plays. */
    readonly chord: readonly number[] | null;
    readonly drum: DrumSound | null;
    /** In steps: the pattern loops after this. */
    readonly length: number;
    readonly events: readonly GridEvent[];
}

export type ValidDamageRule = DamageRule & {
    /** The step of the bar, 0 to 15, that its beat is. */
    readonly step: number;
};

export interface ValidLayer {
    readonly id: LayerId;
    readonly voice: VoiceType;
    /** For `sampled` layers: the recorded instrument that plays. */
    readonly instrument: Instrument | null;
    readonly name: string;
    readonly octave: number;
    readonly pan: number;
    readonly reverb: number;
    readonly echo: number;
    readonly duck: number;
    readonly volume: number;
    readonly cards: boolean;
    /** dB for each intensity, 1 to 7, if it has any. */
    readonly trim: readonly number[] | null;
    readonly rows: readonly ValidRow[];
    readonly damage: readonly ValidDamageRule[];
}

export interface ValidMelodyPart {
    readonly instrument: Instrument;
    readonly octave: number;
    readonly chordNotes: number;
    readonly volume: number;
}

export interface Score {
    readonly bandName: string;
    readonly songName: string;
    readonly tempo: number;
    readonly key: Key;
    readonly buildUp: BuildUp;
    /** How many dB louder each layer gets from intensity 1 to 7. */
    readonly dynamics: number;
    readonly stages: readonly ValidSection[];
    readonly outro: ValidSection;
    /** What plays the melody, if the song has one. */
    readonly melody: ValidMelodyPart | null;
    /** In `layerIds` order. */
    readonly layers: readonly ValidLayer[];
}
