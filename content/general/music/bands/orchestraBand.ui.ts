import { defineBand } from 'common-ui/features/music/types/Score';
import { cellos, harp, horn, timpani, violins } from 'content/general/music/instruments/instruments.ui';

/**
 * A recorded orchestra, over a synth bass: cellos, harp, horns, violins and timpani.
 * Same build-up and damage as the other bands.
 */
export const orchestraBand = defineBand({
    name: 'Recorded orchestra',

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
        // Reactor: the cellos, holding the chord, filling out as its power rises.
        reactor: {
            voice: 'sampled',
            instrument: cellos,
            octave: -1,
            pan: -0.2,
            reverb: 0.45,
            duck: 0.25,
            volume: 0.6,
            cards: false,
            rows: [
                { levels: '1-2', chord: '158', vel: 0.45, grid: '| x--- ---- ---- ---- |' },
                { levels: '3-4', chord: '1358', vel: 0.55, grid: '| x--- ---- ---- ---- |' },
                { levels: '5+', chord: '1358', vel: 0.7, grid: '| x--- ---- x--- ---- |' },
                { levels: 'end', chord: '158', vel: 0.6, grid: '| x--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '1', change: 'add', semitones: 1 },
                { above: 35, beat: '2+', change: 'cut' },
                { above: 50, beat: '1', change: 'add', semitones: 6 },
                { above: 65, beat: '3+', change: 'cut' },
                { above: 80, beat: '1', change: 'shift', semitones: -1, only: 5 },
            ],
        },

        // Helm: harp arpeggios, quicker with power.
        helm: {
            voice: 'sampled',
            instrument: harp,
            octave: 1,
            pan: -0.35,
            reverb: 0.3,
            duck: 0.2,
            volume: 0.55,
            trim: [0, 0, -0.5, 1, 1, 2, 4],
            rows: [
                { levels: '1', vel: 0.5, grid: '| 1-.. 5-.. 8-.. 5-.. |' },
                { levels: '2', vel: 0.5, grid: '| 1.3. 5.8. 5.3. 1.5. |' },
                { levels: '3-4', vel: 0.45, grid: '| 1.35 8.53 1.35 8.53 |' },
                { levels: '5+', vel: 0.42, grid: '| 1358 9853 1358 9853 |' },
                { levels: '6+', vel: 0.35, grid: '| 8... .... 5... .... |' },
                { levels: 'end', vel: 0.6, grid: '| 1358 8--- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '3', change: 'shift', semitones: -1 },
                { above: 35, beat: '1+', change: 'shift', semitones: 1 },
                { above: 50, beat: '4', change: 'stutter' },
                { above: 65, beat: '2', change: 'shift', semitones: 6 },
                { above: 80, beat: '1', change: 'shift', semitones: 1 },
            ],
        },

        // Tactical: the horns, swelling and then calling out.
        tactical: {
            voice: 'sampled',
            instrument: horn,
            pan: 0.15,
            reverb: 0.35,
            duck: 0.15,
            trim: [1, -0.5, -1, 0.5, 2, 2, 1.5],
            rows: [
                { levels: '1', chord: '15', vel: 0.45, grid: '| x--- ---- ---- ---- |' },
                { levels: '2', chord: '135', vel: 0.5, grid: '| x--- ---- x--- ---- |' },
                { levels: '3-4', chord: '135', vel: 0.6, grid: '| x--- ---- ..x- x--- |' },
                { levels: '5+', chord: '1358', vel: 0.7, grid: '| X--- ..x- x--- x-x- |' },
                { levels: '6+', chord: '58', octave: 1, vel: 0.5, grid: '| .... .... .... x-x- |' },
                { levels: '7', chord: '135', octave: 1, vel: 0.45, grid: '| .... ..x. .... ..xx |' },
                { levels: 'end', chord: '1358', vel: 0.8, grid: '| X--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '1', change: 'shift', semitones: -1, only: 5 },
                { above: 35, beat: '2+', change: 'add', semitones: 1 },
                { above: 50, beat: '3', change: 'stutter' },
                { above: 65, beat: '4', change: 'drop' },
                { above: 80, beat: '1', change: 'add', semitones: 6 },
            ],
        },

        // Science: the violins. Long notes at first, then quicker figures.
        science: {
            voice: 'sampled',
            instrument: violins,
            octave: 1,
            pan: 0.35,
            reverb: 0.45,
            volume: 1.27,
            trim: [-2, -1.5, -1, 0.5, 2, 1, 1.5],
            rows: [
                { levels: '1+', vel: 0.45, grid: '| 5--- ---- ---- ---- |' },
                { levels: '2+', vel: 0.4, grid: '| .... .... 3--- ---- |' },
                { levels: '3+', vel: 0.35, grid: '| .... 1--- .... 5--- |' },
                { levels: '4+', vel: 0.3, grid: '| 8-.. 5-.. 8-.. 9-.. |' },
                { levels: '5+', vel: 0.25, octave: 1, grid: '| ..1. ..3. ..5. ..3. |' },
                { levels: '6+', vel: 0.35, octave: 1, grid: '| 5--- ---- ---- ---- |' },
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

        // Engineering: a synth bass under the orchestra, galloping once it's powered up.
        engineer: {
            voice: 'bass',
            name: 'Engineering',
            octave: -1,
            reverb: 0.05,
            duck: 0.4,
            volume: 0.46,
            trim: [-1, -1, -1, 0, -0.5, 1, 1.5],
            rows: [
                { levels: '1-2', vel: 0.7, grid: '| 1--- ---- 1--- ---- |' },
                { levels: '3-4', vel: 0.8, grid: '| 1-.. 1-.. 1-.. 5-.. |' },
                { levels: '5+', vel: 0.8, grid: '| 1-.1 1-.1 1-.1 5-.3 |' },
                { levels: '6+', vel: 0.5, grid: '| .... .... .... ..8. |' },
                { levels: '7', vel: 0.45, octave: 1, grid: '| .... ..5. .... .... |' },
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

        // Hull: timpani on the chord's root and fifth, rolling as its power rises.
        hull: {
            voice: 'sampled',
            instrument: timpani,
            octave: -1,
            reverb: 0.35,
            volume: 2.5,
            cards: false,
            rows: [
                { levels: '1+', vel: 0.8, grid: '| 1--- ---- ---- ---- |' },
                { levels: '2+', vel: 0.6, grid: '| .... .... 5--- ---- |' },
                { levels: '3+', vel: 0.5, grid: '| .... ..1. .... .... |' },
                { levels: '4', vel: 0.45, grid: '| .... .... .... ..55 |' },
                { levels: '5+', vel: 0.5, grid: '| .... .... .... 1111 |' },
                { levels: '6+', vel: 0.4, grid: '| ..1. ..1. ..1. .... |' },
                { levels: 'end', vel: 0.9, grid: '| 1111 1111 1--- ---- |' },
            ],
            damage: [
                { above: 20, beat: '2', change: 'shift', semitones: 5 },
                { above: 35, beat: '3', change: 'drop' },
                { above: 50, beat: '4', change: 'stutter' },
                { above: 65, beat: '2+', change: 'stutter' },
                { above: 80, beat: '3+', change: 'shift', semitones: -7 },
            ],
        },
    },
});
