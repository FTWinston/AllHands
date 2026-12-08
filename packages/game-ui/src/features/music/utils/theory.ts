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

export function midiToFrequency(midi: number) {
    return 440 * 2 ** ((midi - 69) / 12);
}
