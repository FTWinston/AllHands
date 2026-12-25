import type { Instrument } from '../types/Instrument';
import type { Chord, Key } from '../types/ValidScore';

export const scales = {
    minor: [0, 2, 3, 5, 7, 8, 10],
    major: [0, 2, 4, 5, 7, 9, 11],
} as const;

const letterPitchClasses: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const mod = (value: number, by: number) => ((value % by) + by) % by;

/** The pitch class (0 for C, to 11) that a note or chord name starts with, e.g. `F#5` or `Bbm`; null if it doesn't start with one. */
export function pitchClassOf(name: string) {
    const match = /^([A-G])([#b]?)/.exec(name);
    if (!match) {
        return null;
    }
    return mod(letterPitchClasses[match[1]] + (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0), 12);
}

/** The MIDI note number of a note name like `A4` or `Bb3`; null if it isn't one. */
export function noteNameToMidi(name: string) {
    const match = /^([A-G][#b]?)(\d)$/.exec(name);
    return match ? pitchClassOf(match[1])! + 12 * (Number(match[2]) + 1) : null;
}

/** The MIDI note of a note of the key, counted up from the tonic below middle C (0), in the octave below middle C. */
export function keyNote(key: Key, degree: number) {
    return 48 + key.tonic + 12 * Math.floor(degree / 7) + key.scale[mod(degree, 7)];
}

/** A note of a chord, `offset` notes up the key from its root (0 the root, 2 the third, 4 the fifth): the third follows the chord's quality. */
export function chordNote(key: Key, chord: Chord, offset: number) {
    return keyNote(key, chord.degree + offset) + (mod(offset, 7) === 2 ? chord.thirdShift : 0);
}

/** Move a note `steps` notes up or down the key. A note that isn't in the key goes down a major third instead. */
export function shiftInKey(key: Key, midi: number, steps: number) {
    const index = key.scale.findIndex(step => mod(key.tonic + step, 12) === mod(midi, 12));
    if (index < 0) {
        return midi - 4;
    }
    const octave = Math.floor((midi - 48 - key.tonic - key.scale[index]) / 12);
    return keyNote(key, octave * 7 + index + steps);
}

/**
 * How far past an instrument's range its notes may go. Its recordings are about a third apart,
 * so a note two semitones past the last one is stretched no further than the notes between them are.
 */
export const rangeStretch = 2;

const ranges = new WeakMap<Instrument, { readonly low: number; readonly high: number } | null>();

/** An instrument's range, in MIDI notes: its own `range`, or from its lowest recording to its highest. Null for drums. */
export function instrumentRange(instrument: Instrument) {
    if (!ranges.has(instrument)) {
        const notes = (instrument.range ?? Object.keys(instrument.samples ?? {}))
            .map(noteNameToMidi)
            .filter((note): note is number => note !== null);
        ranges.set(instrument, notes.length ? { low: Math.min(...notes), high: Math.max(...notes) } : null);
    }
    return ranges.get(instrument)!;
}

/**
 * How many semitones (a whole number of octaves) to move some notes that play together, as an arranger would, so they're within the instrument's range,
 * give or take `rangeStretch`: down if any is too high, or up if any is too low, as long as that doesn't take any of them out the other side.
 * Their shape stays the same, as they all move together.
 */
export function octaveFold(instrument: Instrument | null, notes: readonly number[]) {
    const range = instrument && instrumentRange(instrument);
    if (!range || !notes.length) {
        return 0;
    }
    const high = Math.max(...notes);
    const low = Math.min(...notes);
    let shift = 0;
    while (high + shift > range.high + rangeStretch && low + shift - 12 >= range.low - rangeStretch) {
        shift -= 12;
    }
    while (low + shift < range.low - rangeStretch && high + shift + 12 <= range.high + rangeStretch) {
        shift += 12;
    }
    return shift;
}

export function midiToFrequency(midi: number) {
    return 440 * 2 ** ((midi - 69) / 12);
}
