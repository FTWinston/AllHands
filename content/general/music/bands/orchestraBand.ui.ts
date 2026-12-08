import { defineBand } from 'common-ui/features/music/types/Score';
import { harp, percussion, timpani, trombone, trumpet, violins } from 'content/general/music/instruments/instruments.ui';

/**
 * A recorded orchestra: timpani, harp, a solo trumpet, violins, trombones and percussion.
 * Same build-up and damage as the other bands. Each section plays louder and busier as its power rises,
 * from long held notes to short ostinatos and arpeggios, which play the instruments' short-note recordings.
 */
export const orchestraBand = defineBand({
    name: 'Recorded orchestra',
    dynamics: 12,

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
        // Reactor: the timpani, the ship's heartbeat, quickening as its power rises (up to 5, like the hull's).
        reactor: {
            voice: 'sampled',
            instrument: timpani,
            octave: -1,
            reverb: 0.35,
            volume: 2.13,
            trim: [0, 0.5, 0.5, 0.5, -1.5, -1.5, -3],
            cards: false,
            rows: [
                { levels: '1-2', vel: 0.5, grid: '| 1-1- .... .... .... |' },
                { levels: '3', vel: 0.55, grid: '| 1-1- .... 1-1- .... |' },
                { levels: '4', vel: 0.6, grid: '| 1-1- .... 1-1- ..5. |' },
                { levels: '5', vel: 0.7, grid: '| 1-1- ..5. 1-1- 5555 |' },
                { levels: 'end', vel: 0.9, grid: '| 1111 1111 1--- ---- |' },
            ],
            damage: [
                // Damage splits each lub-dub pair: its second hit goes a semitone flat, then (with the next rule on its beat) a tritone sharp.
                // At the worst, the heartbeat flutters.
                { above: 20, beat: '1+', change: 'shift', semitones: -1 },
                { above: 35, beat: '3+', change: 'shift', semitones: -1 },
                { above: 50, beat: '1+', change: 'shift', semitones: 7 },
                { above: 65, beat: '3+', change: 'shift', semitones: 7 },
                { above: 80, beat: '1', change: 'stutter' },
            ],
        },

        // Helm: harp arpeggios, quicker and wider with power.
        helm: {
            voice: 'sampled',
            instrument: harp,
            octave: 1,
            pan: -0.35,
            reverb: 0.3,
            duck: 0.2,
            volume: 1.65,
            trim: [1, 0, -1.5, -2, -0.5, 1, 2.5],
            rows: [
                { levels: '1', vel: 0.4, grid: '| 1-.. .... 5-.. .... |' },
                { levels: '2', vel: 0.45, grid: '| 1-.. 5-.. 8-.. 5-.. |' },
                { levels: '3', vel: 0.45, grid: '| 1.3. 5.8. 5.3. 1.5. |' },
                { levels: '4', vel: 0.45, grid: '| 1.35 8.53 1.35 8.53 |' },
                { levels: '5+', vel: 0.45, grid: '| 1358 9853 1358 9853 |' },
                { levels: '6+', vel: 0.4, octave: 1, grid: '| 8... .... 5... .... |' },
                { levels: '7', vel: 0.35, octave: 1, grid: '| .... 1358 .... 9853 |' },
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

        // Tactical: a solo trumpet, which cuts through the rest: a held call at first, then a quicker fanfare,
        // whose every other bar ends on a pair of notes with the second held.
        // It plays one note at a time, so it sounds like one trumpet rather than a section, and its damage shifts notes rather than adding them.
        // It's drier than the other sections, to sit in front of them.
        tactical: {
            voice: 'sampled',
            instrument: trumpet,
            octave: 1,
            pan: 0.15,
            reverb: 0.2,
            duck: 0.15,
            volume: 1.26,
            trim: [-3.5, -3, -1.5, 0, 1.5, 2.5, 3],
            rows: [
                { levels: '1', vel: 0.4, grid: '| 5--- ---- ---- ---- |' },
                { levels: '2', vel: 0.5, grid: '| 5--- ---- 8--- ---- |' },
                { levels: '3', vel: 0.55, grid: '| 5--- ---- ..5- 8--- |' },
                { levels: '4', vel: 0.6, grid: '| 8--- ..5- 8--- 5-.. | 8--- ..5- 8-.5 8--- |' },
                { levels: '5', vel: 0.65, grid: '| 8--- ..5- 8--- 9-8- | 8--- ..5- 9.8- ---- |' },
                { levels: '6', vel: 0.7, grid: '| 8--- ..5- 8--- 5.58 | 8--- ..5- 8.58 ---- |' },
                { levels: '7', vel: 0.75, grid: '| 8.88 8-5- 8.88 9-8- | 8.88 8-5- 9.8- ---- |' },
                { levels: 'end', vel: 0.8, grid: '| 8--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '1', change: 'shift', semitones: -1 },
                { above: 35, beat: '2+', change: 'shift', semitones: 1 },
                { above: 50, beat: '3', change: 'stutter' },
                { above: 65, beat: '4', change: 'drop' },
                { above: 80, beat: '1', change: 'shift', semitones: 6 },
            ],
        },

        // Science: the violins. Long notes at first, then short, quicker figures under them, and a soaring line on top.
        science: {
            voice: 'sampled',
            instrument: violins,
            octave: 1,
            pan: 0.35,
            reverb: 0.45,
            volume: 1.22,
            trim: [-3, -2, -0.5, 0.5, 1.5, 2, 3],
            rows: [
                { levels: '1+', vel: 0.4, grid: '| 5--- ---- ---- ---- |' },
                { levels: '2+', vel: 0.4, grid: '| .... .... 3--- ---- |' },
                { levels: '3+', vel: 0.4, grid: '| .... 1--- .... 5--- |' },
                { levels: '4', vel: 0.4, grid: '| 8-.. 5-.. 8-.. 9-.. |' },
                { levels: '5', vel: 0.45, grid: '| 8.5. 8.5. 9.5. 8.3. |' },
                { levels: '6+', vel: 0.45, grid: '| 8585 9595 8585 9535 |' },
                { levels: '7', vel: 0.45, octave: 1, grid: '| 1--- ---- 3--- 5--- |' },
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

        // Engineering: the trombones, holding the bass line, then marching and galloping once it's powered up,
        // holding the last note of every other bar.
        engineer: {
            voice: 'sampled',
            instrument: trombone,
            name: 'Engineering',
            octave: -1,
            pan: -0.1,
            reverb: 0.3,
            duck: 0.4,
            volume: 1.47,
            trim: [-5, -3, -1, 3, 2, 1.5, 2.5],
            rows: [
                { levels: '1-2', vel: 0.5, grid: '| 1--- ---- 1--- ---- |' },
                { levels: '3', vel: 0.55, grid: '| 1--- --.. 5--- --.. |' },
                { levels: '4', vel: 0.6, grid: '| 1-.. 1-.. 1-.. 5-.. | 1-.. 1-.. 1-.. 5--- |' },
                { levels: '5', vel: 0.65, grid: '| 1-.1 1-.1 1-.1 5-.3 | 1-.1 1-.1 1-.1 5--- |' },
                { levels: '6', vel: 0.7, grid: '| 1.11 1.11 1.11 5.53 | 1.11 1.11 5.53 1--- |' },
                { levels: '7', vel: 0.75, grid: '| 1.11 8.11 1.11 5353 | 1.11 8.11 5353 1--- |' },
                { levels: 'end', vel: 0.8, grid: '| 1--- ---- ---- ---- |' },
            ],
            damage: [
                { above: 20, beat: '4', change: 'shift', semitones: -1 },
                { above: 35, beat: '3', change: 'shift', semitones: 1 },
                { above: 50, beat: '2', change: 'drop' },
                { above: 65, beat: '1', change: 'stutter' },
                { above: 80, beat: '1', change: 'shift', semitones: 6 },
            ],
        },

        // Hull: orchestral percussion. A bass drum at first, then snare, triangle, tenor drum and cymbals as its power rises.
        hull: {
            voice: 'drums',
            instrument: percussion,
            reverb: 0.35,
            cards: false,
            volume: 1.57,
            trim: [4.5, 0, -2.5, -1.5, -0.5, -0.5, -0.5],
            rows: [
                { levels: '1+', drum: 'kick', vel: 0.7, grid: '| x... .... .... .... |' },
                { levels: '2+', drum: 'kick', vel: 0.6, grid: '| .... .... x... .... |' },
                { levels: '2+', drum: 'open', vel: 0.3, grid: '| x... .... .... .... |' },
                { levels: '3+', drum: 'snare', vel: 0.4, grid: '| .... x... .... x... |' },
                { levels: '3+', drum: 'hat', vel: 0.3, grid: '| ..x. ..x. ..x. ..x. |' },
                { levels: '4', drum: 'tom', vel: 0.5, grid: '| .... .... .... x.xx |' },
                { levels: '5', drum: 'snare', vel: 0.35, grid: '| .... .... ..oo xxxx |' },
                { levels: '5', drum: 'kick', vel: 0.6, grid: '| ..x. ..x. ..x. .... |' },
                { levels: '5', drum: 'crash', vel: 0.5, grid: '| x... .... .... .... |' },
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
