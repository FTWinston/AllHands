import { defineSong, type Intensity, type PatternRow, type StageRange } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { violins } from '../instruments/instruments';

/**
 * Calm and full of wonder, in G major, over a G held in the bass the whole way through. It builds more slowly than the band does, a level every 6 bars.
 * Its lift is the A major chord, whose C# is the raised fourth of G (the Lydian mode's sound of wonder): the harmony sways between G and A,
 * and never cadences, ending on G from A rather than from D. The harp rolls an open, rippling figure; the violins sing long notes in rising fourths and fifths.
 */

/** One row for each intensity, 1 to 7, in all stages: each a bar of the same figure, getting busier. */
const byIntensity = (vel: number, bars: readonly string[]): PatternRow[] =>
    bars.map((bar, index) => ({ levels: `${index + 1 as Intensity}`, vel, grid: `| ${bar} |` }));

/** Every stage. */
const all: StageRange = '0+';

export const droneChase = defineSong({
    name: 'Drone Chase',
    tempo: 96,
    key: 'G major',
    // Violins, singing long notes over everything.
    melodyPart: { instrument: violins, volume: 1 },
    buildUp: { build: 6 },

    stages: [
        // The sway on its own: G, and A with its C#.
        { chords: 'G A G A' },
        {
            // Climbing in thirds, then a sixth up, settling on the C chord's E.
            chords: 'G A Em C',
            melody: [
                '| B4--- ---- D5--- ---- | C#5--- ---- E5--- ---- |',
                '| B4--- ---- G5--- ---- | E5--- ---- ---- ---- |',
            ],
        },
        {
            // Rising fourths, a bar at a time, then falling back.
            chords: 'G A Em C',
            melody: [
                '| D5--- ---- G5--- ---- | E5--- ---- A5--- ---- |',
                '| G5--- ---- B5--- ---- | G5--- ---- E5--- ---- |',
            ],
        },
        {
            // Rising fifths, then up to the A chord's C# and E at the top.
            chords: 'Em C G A',
            melody: [
                '| E5--- ---- B5--- ---- | G5--- ---- E6--- ---- |',
                '| D6--- ---- B5--- ---- | C#6--- ---- E6--- ---- |',
            ],
        },
        {
            // High and held, hanging on A at the end of each round rather than coming home.
            chords: 'C G A A',
            melody: [
                '| E6--- ---- G5--- ---- | D6--- ---- B5--- ---- |',
                '| C#6--- ---- E6--- ---- | A5--- ---- ---- ---- |',
            ],
        },
    ],

    // From A to G, not from D: arriving, rather than concluding, on the fifth.
    outro: {
        chords: 'C A G',
        melody: ['| G5--- ---- E5--- ---- | E5--- ---- C#6--- ---- | D6--- ---- ---- ---- |'],
    },

    // The band's layers, with trims that even them out for this song's patterns, key and tempo (from the Balance check story).
    layers: {
        reactor: { ...orchestraBand.layers.reactor, trim: [-1.5, 1, 0.5, 0.5, -3, -2.5, -4] },
        helm: { ...orchestraBand.layers.helm, trim: [-2, -2.5, -0.5, -1.5, 0.5, 2.5, 4.5] },
        tactical: { ...orchestraBand.layers.tactical, trim: [-3, 0, -0.5, 1.5, 1, 3.5, 4] },
        science: { ...orchestraBand.layers.science, trim: [-4, -2, -0.5, 4, 6, 4.5, 4] },
        engineer: { ...orchestraBand.layers.engineer, trim: [-4.5, -2.5, -1, -0.5, 1.5, 2.5, 4.5] },
        hull: { ...orchestraBand.layers.hull, trim: [4.5, 0.5, -1, 0, 1, 1, 1] },
    },

    // The harp, violins, trumpet and trombones play only this song's patterns (keeping the band's end rows); the timpani and percussion play the band's.
    replaceRows: { helm: all, science: all, tactical: all, engineer: all },
    rows: {
        // The harp's figure: root, fifth, octave and ninth, with the third, rolling up and over, quicker with intensity, and sparkling an octave up at the top.
        helm: [
            ...byIntensity(0.42, [
                '1--- 5--- 9--- 5---',
                '1-5- 9-5- 1-5- 9-5-',
                '1-5- 8-3- 1-5- 8-9-',
                '1585 3585 1585 9585',
                '1589 3589 1589 3589',
                '1589 3589 1589 8953',
                '1589 3589 1589 8953',
            ]),
            { levels: '7', vel: 0.32, octave: 1, grid: '| 9--- ---- 8--- ---- |' },
        ],
        // The violins hold the chord's fifth, then its third too, then rock between the octave and the ninth, and soar at the top.
        science: [
            { levels: '1-3', vel: 0.4, grid: '| 5--- ---- ---- ---- |' },
            { levels: '2-3', vel: 0.36, grid: '| .... .... 3--- ---- |' },
            { levels: '4-5', vel: 0.4, grid: '| 8-5- 9-5- 8-5- 9-5- |' },
            { levels: '6+', vel: 0.42, grid: '| 8585 9595 8585 9595 |' },
            { levels: '7', vel: 0.45, octave: 1, grid: '| 3--- ---- 5--- ---- |' },
        ],
        // The trumpet: long, quiet notes from the chord, never a fanfare, moving to the ninth as it rises.
        tactical: [
            { levels: '1-2', vel: 0.4, grid: '| .... .... 5--- ---- |' },
            { levels: '3-4', vel: 0.5, grid: '| 5--- ---- ---- ---- | 3--- ---- ---- ---- |' },
            { levels: '5-6', vel: 0.6, grid: '| 5--- ---- 8--- ---- | 9--- ---- 8--- ---- |' },
            { levels: '7', vel: 0.7, grid: '| 8--- ---- 9--- ---- | 8--- ---- 5--- 8--- |' },
        ],
        // The trombones hold the G under every chord, pulsing gently once they're powered up.
        // A held G in the first stages; then the trombones leave it, following each chord's root and rising through its fifth, more busily with intensity.
        engineer: [
            { stages: '0-1', levels: '1-2', vel: 0.5, grid: '| G2--- ---- ---- ---- |' },
            { stages: '0-1', levels: '3', vel: 0.55, grid: '| G2--- ---- ---- ..G2- |' },
            { stages: '0-1', levels: '4-5', vel: 0.6, grid: '| G2--- ---- G2--- ---- |' },
            { stages: '0-1', levels: '6+', vel: 0.65, grid: '| G2--- --G2- ---- G2--- |' },
            { stages: '2+', levels: '1-2', vel: 0.5, grid: '| 1--- ---- 5--- ---- |' },
            { stages: '2+', levels: '3', vel: 0.55, grid: '| 1--- ---- 5--- ..1- |' },
            { stages: '2+', levels: '4-5', vel: 0.67, grid: '| 1--- ---- 5--- 3--- |' },
            { stages: '2+', levels: '6+', vel: 0.74, grid: '| 1--- --5- 8--- 5--- |' },
        ],
    },
});
