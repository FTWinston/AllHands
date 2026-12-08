import { defineBand } from 'common-ui/features/music/types/Score';

/**
 * A film score of orchestra and synth: strings, horns and timpani, over a synth arpeggio and bass.
 * An electric guitar joins the horns only when tactical is boosted. Same build-up and damage as the other bands.
 */
export const hybridBand = defineBand({
    name: 'Orchestral hybrid',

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
        // Reactor: low strings, holding the chord, filling out as its power rises.
        reactor: {
            voice: 'strings',
            octave: -1,
            reverb: 0.5,
            duck: 0.25,
            volume: 1.1,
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

        // Helm: the synth, a sequenced arpeggio under the orchestra.
        helm: {
            voice: 'pluck',
            octave: 1,
            pan: -0.35,
            reverb: 0.25,
            echo: 0.2,
            duck: 0.3,
            trim: [-2, -1, -2.5, -1.5, 0, 1, 2],
            rows: [
                { levels: '1', vel: 0.5, grid: '| 1-.. 5-.. 8-.. 5-.. |' },
                { levels: '2', vel: 0.45, grid: '| 1.5. 8.5. 1.5. 8.5. |' },
                { levels: '3-4', vel: 0.42, grid: '| 1585 1585 1585 1585 |' },
                { levels: '5+', vel: 0.4, grid: '| 1585 3585 1585 3589 |' },
                { levels: '6+', vel: 0.3, octave: 1, grid: '| 8... .... 8... .... |' },
                { levels: 'end', vel: 0.6, grid: '| 1-5- 8--- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '3', change: 'shift', semitones: -1 },
                { above: 35, beat: '1+', change: 'shift', semitones: 1 },
                { above: 50, beat: '4', change: 'stutter' },
                { above: 65, beat: '2', change: 'shift', semitones: 6 },
                { above: 80, beat: '1', change: 'shift', semitones: 1 },
            ],
        },

        // Tactical: the horns, swelling and then calling out. Boosted, an electric guitar comes in under them.
        tactical: {
            voice: 'horns',
            pan: 0.15,
            reverb: 0.35,
            duck: 0.15,
            volume: 0.45,
            // The guitar coming in at 6 and 7 is louder still.
            trim: [0.5, -0.5, -1.5, 0, 0, -3.5, -2.5],
            rows: [
                { levels: '1', chord: '15', vel: 0.45, grid: '| x--- ---- ---- ---- |' },
                { levels: '2', chord: '135', vel: 0.5, grid: '| x--- ---- x--- ---- |' },
                { levels: '3-4', chord: '135', vel: 0.6, grid: '| x--- ---- ..x- x--- |' },
                { levels: '5+', chord: '1358', vel: 0.7, grid: '| X--- ..x- x--- x-x- |' },
                { levels: '6+', voice: 'guitar', octave: -1, vel: 0.55, grid: '| P--- ---- P--- ---- |' },
                { levels: '7', voice: 'guitar', octave: -1, vel: 0.45, grid: '| .... ..m. .... ..mm |' },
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

        // Science: high violins. Long notes at first, then quick spiccato figures.
        science: {
            voice: 'strings',
            octave: 1,
            pan: 0.35,
            reverb: 0.45,
            echo: 0.1,
            volume: 1.35,
            trim: [1, 0.5, -0.5, 0, 1, 0, 1.5],
            rows: [
                { levels: '1+', vel: 0.45, grid: '| 5--- ---- ---- ---- |' },
                { levels: '2+', vel: 0.4, grid: '| .... .... 3--- ---- |' },
                { levels: '3+', vel: 0.35, octave: 1, grid: '| .... 1--- .... 5--- |' },
                { levels: '4+', vel: 0.3, octave: 1, grid: '| 1.3. 5.3. 1.3. 5.8. |' },
                { levels: '5+', vel: 0.25, octave: 1, grid: '| ..8. ..5. ..8. ..9. |' },
                { levels: '6+', vel: 0.35, octave: 2, grid: '| 1--- ---- ---- ---- |' },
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

        // Engineering: the synth bass, galloping once it's powered up.
        engineer: {
            voice: 'bass',
            name: 'Engineering',
            octave: -1,
            reverb: 0.05,
            duck: 0.4,
            volume: 0.46,
            trim: [-1, -1, -0.5, 0, 0, 1, 1.5],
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

        // Hull: timpani on the chord's root and fifth, with a light kit coming in as its power rises.
        hull: {
            voice: 'drums',
            reverb: 0.35,
            volume: 0.78,
            cards: false,
            rows: [
                { levels: '1+', voice: 'timpani', octave: -1, vel: 0.8, grid: '| 1--- ---- ---- ---- |' },
                { levels: '2+', voice: 'timpani', octave: -1, vel: 0.6, grid: '| .... .... 5--- ---- |' },
                { levels: '3+', drum: 'kick', vel: 0.6, grid: '| x... .... .... .... |' },
                { levels: '3+', drum: 'snare', vel: 0.5, grid: '| .... x... .... x... |' },
                { levels: '4+', drum: 'hat', vel: 0.35, grid: '| x.x. x.x. x.x. x.x. |' },
                { levels: '5+', voice: 'timpani', octave: -1, vel: 0.5, grid: '| .... .... .... 1111 |' },
                { levels: '5+', drum: 'snare', vel: 0.3, grid: '| .... ...o .... ..o. |' },
                { levels: '6+', drum: 'kick', grid: '| .... .... x... .... |' },
                { levels: '7', drum: 'crash', grid: '| x... .... .... .... |' },
                { levels: 'end', voice: 'timpani', octave: -1, vel: 0.9, grid: '| 1111 1111 1--- ---- |' },
                { levels: 'end', drum: 'crash', grid: '| .... .... X... .... |' },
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
