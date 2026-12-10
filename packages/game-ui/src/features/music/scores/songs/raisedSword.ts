import { defineSong } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { trumpet } from '../instruments/instruments';

/**
 * A heroic march in D major, like a fantasy film's main title: a brass theme that leaps up a fourth from a dotted pickup and climbs through its chords,
 * over the band's galloping trombones, timpani and harp. The trumpet's own layer answers the theme in short fanfares at the end of each bar.
 * Its third stage darkens G major to G minor, then lifts to E major, before the theme's return. It ends in D major, by way of G and A.
 */

export const raisedSword = defineSong({
    name: 'Raised Sword',
    tempo: 116,
    key: 'D major',
    // A brass section: trumpets, each note of the theme played as a chord with the two chord notes under it.
    melodyPart: { instrument: trumpet, chordNotes: 2, lead: 4, volume: 0.43 },

    stages: [
        { chords: 'D D G D' },
        {
            // The pickup, a leap up a fourth, then up through G major.
            chords: 'D G D A',
            melody: [
                '| A4----- .A4 D5--- ---- | B4--- D5--- G5--- ---- |',
                '| F#5--- D5--- A4--- D5--- | E5--- ---- C#5--- A4--- |',
            ],
        },
        {
            chords: 'Bm G D A',
            melody: [
                '| F#5--- ---- D5--- B4--- | D5--- ---- G5--- ---- |',
                '| F#5--- A5--- F#5--- D5--- | C#5--- E5--- A5--- ---- |',
            ],
        },
        {
            // G major darkened to G minor, then lifted to E major.
            chords: 'G Gm D E',
            melody: [
                '| B4--- D5--- G5----- .G5 | Bb5--- ---- G5--- D5--- |',
                '| F#5--- ---- A5--- ---- | G#5--- ---- B5--- ---- |',
            ],
        },
        {
            // The theme's return, reaching higher.
            chords: 'D Bm G A',
            melody: [
                '| A4----- .A4 D5--- A5--- | B5--- ---- F#5--- D5--- |',
                '| G5--- ---- B5--- G5--- | A5--- ---- E5--- C#5--- |',
            ],
        },
    ],

    // G and A, then home to D.
    outro: {
        chords: 'G A D',
        melody: ['| G5--- ---- D5--- G5--- | E5--- A5--- C#5--- E5--- | D5--- ---- ---- ---- |'],
    },

    // The band's layers, with trims that even them out for this song's patterns, key and tempo (from the Balance check story).
    layers: {
        reactor: { ...orchestraBand.layers.reactor, trim: [1, 1.5, -0.5, 0.5, -3, -3.5, -5] },
        helm: { ...orchestraBand.layers.helm, trim: [1, -1, -2, -1.5, -1, 0.5, 2] },
        tactical: { ...orchestraBand.layers.tactical, trim: [-1, 0.5, 0, 0, 1, 2.5, 2.5] },
        science: { ...orchestraBand.layers.science, trim: [-2, -2.5, -1, 0.5, 1.5, 1, 2.5] },
        engineer: { ...orchestraBand.layers.engineer, trim: [-5, -3.5, -0.5, 3, 1.5, 1.5, 2.5] },
        hull: { ...orchestraBand.layers.hull, trim: [4.5, -0.5, -1.5, -1, 0, 0, 0] },
    },

    // The trumpet plays only this song's patterns (keeping the band's end rows); the rest play the band's.
    replaceRows: { tactical: '0+' },
    rows: {
        // The trumpet answers the theme at the end of each bar, in short fanfares, quicker and more often with intensity.
        tactical: [
            { levels: '1', vel: 0.4, grid: '| .... .... .... .... | .... .... 5--- ---- |' },
            { levels: '2', vel: 0.5, grid: '| .... .... .... .... | .... .... 5-.. 8--- |' },
            { levels: '3', vel: 0.55, grid: '| .... .... .... 5-8- | .... .... 5-.. 8--- |' },
            { levels: '4', vel: 0.6, grid: '| .... .... ..55 8--- | .... .... 5-.5 8--- |' },
            { levels: '5', vel: 0.65, grid: '| .... ..5. ..55 8--- | .... .... 5.58 9-8- |' },
            { levels: '6', vel: 0.7, grid: '| 8... ..5. ..55 8--- | 8... ..5. 5.58 9-8- |' },
            { levels: '7', vel: 0.75, grid: '| 8.88 8... ..55 8--- | 8.88 8-5- 5.58 9-8- |' },
        ],
        // A march's snare, leading into each backbeat.
        hull: [
            { levels: '4+', drum: 'snare', vel: 0.3, grid: '| .... ..ox .... ..ox |' },
        ],
    },
});
