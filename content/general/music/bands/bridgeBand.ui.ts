import { defineBand } from 'common-ui/features/music/types/Score';

/**
 * The band from the music prototype: every encounter's layers, patterns and damage rules.
 * Each encounter's song sets the tempo, key, chords and melodies, and can replace any of these layers.
 */
export const bridgeBand = defineBand({
    name: 'Bridge band',

    // Each layer plays at the lower of its power and the ceiling, which starts at 1 and rises a level every 4 bars, up to 3.
    // Heat from cards, hits and shots pushes it higher, then fades over 15 seconds.
    // Only the two highest-powered layers go above level 2; card boosts always do.
    buildUp: {
        build: 4,
        calm: 3,
        leaders: 2,
        background: 2,
        heat: { card: 0.15, hit: 0.3, shots: 0.35, fade: 15 },
    },

    layers: {
        // Each crew layer's trim evens it out onto the same loudness curve, as measured by the Balance check story.
        // The reactor and hull don't play cards, and stay further back in the mix than the four crew stations.
        // Reactor: the hum under everything. Its chords fill out as its power rises.
        reactor: {
            voice: 'pad',
            pan: -0.1,
            reverb: 0.4,
            duck: 0.6,
            volume: 0.63,
            trim: [-1, 0.5, -0.5, 0.5, 0, 0.5, 0.5],
            cards: false,
            rows: [
                { levels: '1-2', chord: '135', vel: 0.4, grid: '| x--- ---- ---- ---- |' },
                { levels: '3-4', chord: '1357', vel: 0.55, grid: '| x--- ---- ---- ---- |' },
                { levels: '5+', chord: '13579', vel: 0.75, grid: '| x--- ---- x--- ---- |' },
                { levels: 'end', chord: '1358', vel: 0.6, grid: '| x--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '1', change: 'add', semitones: 1 },
                { above: 35, beat: '2+', change: 'cut' },
                { above: 50, beat: '1', change: 'add', semitones: 6 },
                { above: 65, beat: '3+', change: 'cut' },
                { above: 80, beat: '1', change: 'shift', semitones: -1, only: 5 },
            ],
        },

        helm: {
            voice: 'pluck',
            octave: 1,
            pan: -0.35,
            reverb: 0.18,
            echo: 0.12,
            duck: 0.3,
            volume: 0.76,
            trim: [-2, -1, 0, 1, 0, 0.5, 1.5],
            rows: [
                { levels: '1-2', vel: 0.65, grid: '| 1--- .... 5--- .... |' },
                { levels: '2', vel: 0.5, grid: '| .... 3--- .... 8--- |' },
                { levels: '3-4', vel: 0.45, grid: '| 1-3- 5-8- 5-3- 5-8- |' },
                { levels: '5+', vel: 0.5, grid: '| 1358 5853 1358 9853 |' },
                { levels: '6+', vel: 0.45, octave: 1, grid: '| 8-.. .... 8-.. .... |' },
                { levels: 'end', vel: 0.6, grid: '| 1-3- 5-8- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '3', change: 'shift', semitones: -1 },
                { above: 35, beat: '1+', change: 'shift', semitones: 1 },
                { above: 50, beat: '4', change: 'stutter' },
                { above: 65, beat: '2', change: 'shift', semitones: 6 },
                { above: 80, beat: '1', change: 'shift', semitones: 1 },
            ],
        },

        // Tactical: power chords underneath, and a little lead guitar shadowing the melody.
        // "M" plays whatever note the melody has at that step (an octave down here); "harmony: -2" plays it a third below.
        // The amp gets more drive and brightness with each intensity. More drive is louder too, so "trim" turns it back down.
        tactical: {
            voice: 'guitar',
            octave: -1,
            reverb: 0.15,
            echo: 0.08,
            duck: 0.2,
            volume: 0.36,
            trim: [5.5, -0.5, 0, 0.5, -2.5, -2, -0.5],
            rows: [
                { levels: '1', vel: 0.45, grid: '| P--- ---- ---- ---- |' },
                { levels: '2', vel: 0.5, grid: '| P--- ---- P--- ---- |' },
                { levels: '3-4', vel: 0.55, grid: '| P--- ---- ---- ---- |' },
                { levels: '3+', vel: 0.55, grid: '| M--- ---- M--- ---- |' },
                { levels: '5+', vel: 0.6, grid: '| P--- ---- P--- ---- |' },
                { levels: '5+', vel: 0.5, grid: '| .... M--- .... M--- |' },
                { levels: '6+', vel: 0.35, harmony: -2, grid: '| M--- ---- M--- ---- |' },
                { levels: '7', vel: 0.45, grid: '| .... ..m. .... ..mm |' },
                { levels: 'end', vel: 0.8, grid: '| P--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '1', change: 'shift', semitones: -1, only: 5 },
                { above: 35, beat: '3', change: 'shift', semitones: 1 },
                { above: 50, beat: '2', change: 'stutter' },
                { above: 65, beat: '3', change: 'drop' },
                { above: 80, beat: '1', change: 'shift', semitones: 1 },
            ],
        },

        science: {
            voice: 'bell',
            octave: 2,
            pan: 0.35,
            reverb: 0.25,
            echo: 0.25,
            volume: 1.33,
            trim: [0, 1.5, 0, -1, -0.5, 1, 0.5],
            rows: [
                { levels: '1+', vel: 0.5, grid: '| 5--- ---- .... .... |' },
                { levels: '2+', vel: 0.4, grid: '| .... .... 3--- ---- |' },
                { levels: '3+', vel: 0.4, grid: '| .... 8--- .... 5--- |' },
                { levels: '4+', vel: 0.25, octave: 1, grid: '| ..3- ..1- ..5- ..3- |' },
                { levels: '5+', vel: 0.18, octave: 1, grid: '| .1.3 .5.3 .1.5 .3.1 |' },
                { levels: '6+', vel: 0.25, grid: '| 1--- ---- ---- ---- |' },
                { levels: 'end', vel: 0.5, grid: '| 8--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 25, beat: '1', change: 'shift', semitones: -1 },
                { above: 40, beat: '3', change: 'shift', semitones: 1 },
                { above: 55, beat: '2', change: 'stutter' },
                { above: 70, beat: '4', change: 'shift', semitones: 6 },
                { above: 85, beat: '1+', change: 'drop' },
            ],
        },

        // Engineering: the bassline, the one low part that moves. It gets busier with power,
        // and its filter opens up so it still cuts through on small speakers.
        engineer: {
            voice: 'bass',
            name: 'Engineering',
            octave: -1,
            reverb: 0.05,
            duck: 0.4,
            volume: 0.28,
            trim: [-1, 0, -1, 0, 1, 1, 1.5],
            rows: [
                { levels: '1-2', vel: 0.7, grid: '| 1--- ---- ---- --.. |' },
                { levels: '2', vel: 0.5, grid: '| .... .... .... ..5- |' },
                { levels: '3-4', vel: 0.85, grid: '| 1-.. 1-.. 5-.. 1-.. |' },
                { levels: '3-4', vel: 0.45, grid: '| ..1- ..8- ..1- ..3- |' },
                { levels: '5+', vel: 0.9, grid: '| 1-.. 1-.. 1-.. 1-.. |' },
                { levels: '5', vel: 0.55, grid: '| ...1 ..81 ..15 ..85 |' },
                { levels: '6+', vel: 0.7, grid: '| ..31 ..81 ..35 .585 |' },
                { levels: '7', vel: 0.45, octave: 1, grid: '| .... ..5. .... ..8. |' },
                { levels: 'end', vel: 0.9, grid: '| 1--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '4', change: 'shift', semitones: -1 },
                { above: 35, beat: '3', change: 'shift', semitones: 1 },
                { above: 50, beat: '2', change: 'drop' },
                { above: 65, beat: '1', change: 'stutter' },
                { above: 80, beat: '1', change: 'shift', semitones: 6 },
            ],
        },

        // Hull intensity is its power level. It doesn't play cards.
        hull: {
            voice: 'drums',
            reverb: 0.08,
            volume: 0.53,
            trim: [-3, 0.5, 1.5, 1, 0.5, 0.5, 0.5],
            cards: false,
            rows: [
                { levels: '1+', drum: 'kick', grid: '| X... .... x... .... |' },
                { levels: '2+', drum: 'hat', vel: 0.5, grid: '| ..x. ..x. ..x. ..x. |' },
                { levels: '3+', drum: 'snare', grid: '| .... X... .... X... |' },
                { levels: '4+', drum: 'kick', grid: '| .... .... ..x. .... |' },
                { levels: '4+', drum: 'hat', vel: 0.5, grid: '| x... x... x... x... |' },
                { levels: '5+', drum: 'kick', grid: '| .... x... .... x... |' },
                { levels: '5+', drum: 'hat', vel: 0.5, grid: '| .o.o .o.o .o.o .o.o |' },
                { levels: '5+', drum: 'snare', grid: '| .... ...o .... .... |' },
                { levels: '5+', drum: 'open', grid: '| .... .... .... ..x. |' },
                { levels: '6+', drum: 'tom', grid: '| .... .... .... .xxX |' },
                { levels: '7', drum: 'crash', grid: '| x... .... .... .... |' },
                { levels: 'end', drum: 'kick', grid: '| X... .... .... .... |' },
                { levels: 'end', drum: 'crash', grid: '| X... .... .... .... |' },
            ],
            damage: [
                // Percussion's damage is all rhythm, on hits it plays even at low power: it stutters, then stumbles, but never loses its beat.
                { above: 20, beat: '1', change: 'stutter' },
                { above: 35, beat: '3', change: 'late' },
                { above: 50, beat: '2', change: 'stutter' },
                { above: 65, beat: '4', change: 'late' },
                { above: 80, beat: '1', change: 'late' },
            ],
        },
    },
});
