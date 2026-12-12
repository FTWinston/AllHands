import { defineSong } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { cellos } from '../instruments/instruments';

/**
 * Wary and searching, in D minor, but in its Dorian form: its G chord is major, with B rather than Bb, which makes the minor key sound curious rather than gloomy.
 * A D is held in the bass throughout, so every chord above it is coloured by it. The violins tick on D and A like a clock, quickening with intensity;
 * the cellos enter on long notes. It ends in D major, the first time the D is bright.
 */

export const firstWords = defineSong({
    name: 'First Words',
    tempo: 96,
    key: 'D minor',
    // Cellos, an octave down, playing each melody note as a chord with the two chord notes under it.
    melodyPart: { instrument: cellos, octave: -1, chordNotes: 2, lead: 4, volume: 0.53 },

    stages: [
        // D minor and G major, over the held D.
        { chords: 'Dm Dm G G' },
        {
            // The B over G is the Dorian lift.
            chords: 'Dm G Dm G',
            melody: [
                '| A4--- ---- ---- ---- | B4--- ---- ---- ---- |',
                '| A4--- ---- D5--- ---- | B4--- ---- G4--- ---- |',
            ],
        },
        {
            // Major chords, each a step from the last, over the D: F, C and G.
            chords: 'Dm F C G',
            melody: [
                '| D5--- ---- A4--- ---- | C5--- ---- F5--- ---- |',
                '| E5--- ---- G5--- ---- | D5--- ---- B4--- ---- |',
            ],
        },
        {
            // Climbing through each chord to its top, and to B at the end of each round.
            chords: 'F G C G',
            melody: [
                '| A4--- ---- C5--- F5--- | G5--- ---- D5--- B4--- |',
                '| C5--- ---- E5--- G5--- | B5--- ---- ---- ---- |',
            ],
        },
        {
            // Higher, up to the D at the top.
            chords: 'Dm C G G',
            melody: [
                '| F5--- ---- A5--- ---- | G5--- ---- E5--- ---- |',
                '| D5--- ---- G5--- B5--- | D6--- ---- ---- ---- |',
            ],
        },
    ],

    // C and G, then D major: bright at last.
    outro: {
        chords: 'C G D',
        melody: ['| E5--- ---- G5--- ---- | D5--- ---- B4--- ---- | F#5--- ---- ---- ---- |'],
    },

    // The band's layers, with trims that even them out for this song's patterns, key and tempo (from the Balance check story).
    layers: {
        reactor: { ...orchestraBand.layers.reactor, trim: [0, 2.5, 2.5, 1.5, -1.5, -0.5, -3.5] },
        tactical: { ...orchestraBand.layers.tactical, trim: [-3.5, -1.5, -1, 1, 1, 3.5, 5] },
        science: { ...orchestraBand.layers.science, trim: [-1, 1, 2.5, 2.5, 3.5, 5, 6] },
        engineer: { ...orchestraBand.layers.engineer, trim: [-4.5, -2.5, -1, -0.5, 1.5, 2.5, 4.5] },
        hull: { ...orchestraBand.layers.hull, trim: [4.5, 0.5, -1, 0, 1, 1, 1] },
    },

    // The violins, trumpet and trombones play only this song's patterns (keeping the band's end rows); the harp, timpani and percussion play the band's.
    replaceRows: { science: '0+', tactical: '0+', engineer: '0+' },
    rows: {
        // The violins tick between A and D, in crotchets, then quavers, then semiquavers, spreading over two octaves, with a line rising through the chord over them at the top.
        // The ticking never runs on for long: every other bar it stops on a held note, or turns to the chord's own notes, rising through it.
        science: [
            { levels: '1', vel: 0.48, grid: '| A4-.. D5-.. A4-.. D5-.. | A4-.. D5-.. 3--- ---- |' },
            { levels: '2', vel: 0.42, grid: '| A4.D5. A4.D5. A4.D5. A4.D5. | A4.D5. A4.D5. 3-.. 5-.. |' },
            {
                levels: '3',
                vel: 0.4,
                grid: '| A4.D5. A4.D5. A4.D5. A4D5A4D5 | D5--- ---- ---- ---- | A4.D5. A4.D5. A4.D5. A4D5A4D5 | 3-5- 8-5- 3--- ---- |',
            },
            {
                levels: '4',
                vel: 0.4,
                grid: '| A4D5A4D5 A4D5A4D5 A4D5A4D5 A4D5A4D5 | A4D5A4D5 A4D5A4D5 D5--- ---- '
                    + '| A4D5A4D5 A4D5A4D5 A4D5A4D5 A4D5A4D5 | 1358 5358 3--- ---- |',
            },
            {
                levels: '5',
                vel: 0.42,
                grid: '| A4D5A5D5 A4D5A5D5 A4D5A5D5 A4D5A5D5 | A4D5A5D5 A4D5A5D5 A5--- ---- '
                    + '| A4D5A5D5 A4D5A5D5 3535 8585 | 1358 1358 8--- 5--- |',
            },
            {
                levels: '6+',
                vel: 0.45,
                grid: '| A4D5A5D6 A5D5A4D5 A4D5A5D6 A5D5A4D5 | A4D5A5D6 A5D5A4D5 D6--- ---- '
                    + '| 1358 8531 1358 8531 | A4D5A5D6 A5D5A4D5 A5--- D6--- |',
            },
            { levels: '7', vel: 0.45, grid: '| 3--- ---- 5--- 8--- |' },
        ],
        // The trumpet: a distant call on the chord's fifth, then its ninth, only quickening at the top.
        tactical: [
            { levels: '1-2', vel: 0.4, grid: '| .... .... .... .... | 5--- ---- ---- ---- |' },
            { levels: '3-4', vel: 0.5, grid: '| 5--- ---- ---- ---- | 9--- ---- 8--- ---- |' },
            { levels: '5-6', vel: 0.6, grid: '| 5--- ---- 8--- ---- | 9--- ---- 8--- 5--- |' },
            { levels: '7', vel: 0.7, grid: '| 8--- ..8- 9--- ---- | 8--- ..5- 8--- ---- |' },
        ],
        // The trombones hold the D under every chord, pulsing once they're powered up.
        engineer: [
            { levels: '1-2', vel: 0.5, grid: '| D2--- ---- ---- ---- |' },
            { levels: '3', vel: 0.55, grid: '| D2--- ---- ---- ..D2- |' },
            { levels: '4-5', vel: 0.6, grid: '| D2--- ---- D2--- ---- |' },
            { levels: '6+', vel: 0.65, grid: '| D2--- --D2- ---- D2--- |' },
        ],
    },
});
