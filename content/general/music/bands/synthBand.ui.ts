import { defineBand } from 'common-ui/features/music/types/Score';

/**
 * An early-1980s synth film score: string pads, a sequenced arpeggio and octave-pulse bass, brass stabs, glassy bells and big drums.
 * The same layers, build-up and damage as the Bridge band, with synthesisers where it has a guitar.
 */
export const synthBand = defineBand({
    name: 'Synth score',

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
        // Reactor: wide, slow string chords. Open fifths and octaves at first, filling out as its power rises.
        reactor: {
            voice: 'pad',
            reverb: 0.55,
            duck: 0.3,
            volume: 0.68,
            trim: [0, 0.5, -0.5, 0.5, 0, 0.5, 0.5],
            cards: false,
            rows: [
                { levels: '1-2', chord: '158', vel: 0.4, grid: '| x--- ---- ---- ---- |' },
                { levels: '3-4', chord: '1358', vel: 0.55, grid: '| x--- ---- ---- ---- |' },
                { levels: '5+', chord: '13589', vel: 0.7, grid: '| x--- ---- ---- ---- |' },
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

        // Helm: the sequencer, running up and down the chord, quicker with power.
        helm: {
            voice: 'pluck',
            octave: 1,
            pan: -0.3,
            reverb: 0.2,
            echo: 0.2,
            duck: 0.3,
            volume: 0.88,
            trim: [-2, -0.5, 0, 1, -0.5, -0.5, 1],
            rows: [
                { levels: '1', vel: 0.55, grid: '| 1-.. .... 5-.. .... |' },
                { levels: '2', vel: 0.5, grid: '| 1-.. 5-.. 8-.. 5-.. |' },
                { levels: '3-4', vel: 0.45, grid: '| 1.5. 8.5. 1.5. 8.5. |' },
                { levels: '5+', vel: 0.42, grid: '| 1581 5815 1581 5853 |' },
                { levels: '6+', vel: 0.35, octave: 1, grid: '| ..8. ..8. ..8. ..9. |' },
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

        // Tactical: polysynth brass. A held swell at first, then stabs that get punchier and more syncopated.
        tactical: {
            voice: 'brass',
            pan: 0.15,
            reverb: 0.3,
            echo: 0.05,
            duck: 0.2,
            volume: 0.96,
            trim: [-1.5, -2.5, -0.5, 0.5, 1, 1.5, 2],
            rows: [
                { levels: '1', chord: '15', vel: 0.45, grid: '| x--- ---- ---- ---- |' },
                { levels: '2', chord: '135', vel: 0.5, grid: '| x--- ---- ..x- ---- |' },
                { levels: '3-4', chord: '135', vel: 0.6, grid: '| x-.. ...x --.. .... |' },
                { levels: '5+', chord: '1358', vel: 0.7, grid: '| X-.. ..x- ..x- x-.. |' },
                { levels: '6+', chord: '58', octave: 1, vel: 0.5, grid: '| .... .... .... ..xX |' },
                { levels: '7', chord: '1358', vel: 0.55, grid: '| .... X-.. .... .... |' },
                { levels: 'end', chord: '1358', vel: 0.8, grid: '| X--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '1', change: 'shift', semitones: -1, only: 5 },
                { above: 35, beat: '2+', change: 'add', semitones: 1 },
                { above: 50, beat: '3+', change: 'stutter' },
                { above: 65, beat: '4', change: 'drop' },
                { above: 80, beat: '1', change: 'add', semitones: 6 },
            ],
        },

        // Science: glassy bells, high up and far back, with long echoes.
        science: {
            voice: 'bell',
            octave: 2,
            pan: 0.35,
            reverb: 0.35,
            echo: 0.35,
            volume: 1.6,
            trim: [-2, -1, 0, -0.5, -0.5, 1, 1.5],
            rows: [
                { levels: '1+', vel: 0.45, grid: '| 8--- ---- ---- ---- |' },
                { levels: '2+', vel: 0.35, grid: '| .... .... .... 5--- |' },
                { levels: '3+', vel: 0.35, grid: '| .... ..3- .... .... |' },
                { levels: '4+', vel: 0.22, octave: 1, grid: '| .... 1... ..5. .... |' },
                { levels: '5+', vel: 0.16, octave: 1, grid: '| ..1. ..3. ..5. ..8. |' },
                { levels: '6+', vel: 0.22, grid: '| .... .... 9--- ---- |' },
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

        // Engineering: a sequenced bass, pulsing in eighths and then octaves, and in sixteenths when boosted.
        engineer: {
            voice: 'bass',
            name: 'Engineering',
            octave: -1,
            reverb: 0.05,
            duck: 0.5,
            volume: 0.27,
            trim: [-1.5, -0.5, -1.5, -0.5, -0.5, 1, 2],
            rows: [
                { levels: '1-2', vel: 0.7, grid: '| 1--- ---- 1--- ---- |' },
                { levels: '3-4', vel: 0.75, grid: '| 1-1- 1-1- 1-1- 1-1- |' },
                { levels: '5', vel: 0.8, grid: '| 1-8- 1-8- 1-8- 1-8- |' },
                { levels: '6', vel: 0.8, grid: '| 1-8- 1-8- 1-8- 5-3- |' },
                { levels: '7', vel: 0.7, grid: '| 1818 1818 1818 5835 |' },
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

        // Hull: big, roomy drums, with tom fills.
        hull: {
            voice: 'drums',
            reverb: 0.3,
            volume: 0.49,
            trim: [-3, 0.5, 1, 2, -0.5, 0, 0],
            cards: false,
            rows: [
                { levels: '1+', drum: 'kick', grid: '| X... .... .... .... |' },
                { levels: '2+', drum: 'kick', grid: '| .... .... x... .... |' },
                { levels: '2+', drum: 'hat', vel: 0.4, grid: '| x.x. x.x. x.x. x.x. |' },
                { levels: '3+', drum: 'snare', grid: '| .... X... .... X... |' },
                { levels: '4-5', drum: 'tom', grid: '| .... .... .... ..xx |' },
                { levels: '5+', drum: 'kick', grid: '| .... ..x. x... .... |' },
                { levels: '5+', drum: 'hat', vel: 0.35, grid: '| .o.o .o.o .o.o .o.o |' },
                { levels: '6+', drum: 'tom', grid: '| .... .... ..xx xXX. |' },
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
