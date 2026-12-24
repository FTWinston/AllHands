import { defineSong } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { trumpet } from '../instruments/instruments';

/**
 * A brash, heroic march in D major at 138 bpm, like a fantasy film's main title: a brass theme of short, punched pickups into long notes, climbing through its chords,
 * over the band's galloping trombones, with timpani rolling into each bar, the violins sweeping up into it, a march snare and cymbal crashes.
 * The trumpet's own layer answers the theme in short fanfares at the end of each bar.
 * Its third stage darkens G major to G minor, then lifts to E major, before the theme's return. It ends in D major, by way of G and A.
 */

export const raisedSword = defineSong({
    name: 'Raised Sword',
    tempo: 138,
    key: 'D major',
    // A brass section: trumpets, each note of the theme played as a chord with the two chord notes under it, the theme's own note harder, so brighter.
    // It's meant to be brash, so it's about 1.5 dB louder than the other songs' melodies, as Spin Match's organ is.
    melodyPart: { instrument: trumpet, chordNotes: 2, lead: 6, volume: 0.43 },

    stages: [
        { chords: 'D D G D' },
        {
            // A punched pickup, up a fourth, then up through D major, and down through G.
            chords: 'D G D A',
            melody: [
                '| A4-.A4 D5--- --.D5 F#5-.. | G5--- ---- D5-.B4 G4--- |',
                '| F#5-.F#5 A5--- D5-.F#5 A5--- | E5--- --.E5 C#5-.A4 E5--- |',
            ],
        },
        {
            chords: 'Bm G D A',
            melody: [
                '| F#5-.F#5 B5--- ---- F#5--- | G5-.G5 B5--- ---- G5--- |',
                '| A5-.A5 F#5--- D5--- F#5--- | E5-.E5 A5--- ---- C#5--- |',
            ],
        },
        {
            // G major darkened to G minor, then lifted to E major.
            chords: 'G Gm D E',
            melody: [
                '| D5-.D5 G5--- B5--- G5--- | D5-.D5 G5--- Bb5--- ---- |',
                '| A5-.A5 F#5--- A5--- D5--- | G#5-.G#5 B5--- E5--- G#5--- |',
            ],
        },
        {
            // The theme's return, reaching higher.
            chords: 'D Bm G A',
            melody: [
                '| A4-.A4 D5--- F#5--- A5--- | B5-.B5 F#5--- D5--- F#5--- |',
                '| G5-.G5 B5--- D5--- G5--- | A5-.A5 E5--- C#5--- A4--- |',
            ],
        },
    ],

    // G and A, then home to D.
    outro: {
        chords: 'G A D',
        melody: ['| G5-.G5 D5--- B4--- D5--- | E5-.E5 A5--- C#5--- E5--- | D5--- ---- ---- ---- |'],
    },

    // The band's layers, with trims that even them out for this song's patterns, key and tempo (from the Balance check story).
    layers: {
        reactor: { ...orchestraBand.layers.reactor, trim: [-0.5, 1.5, -2.5, -2.5, -4, -4, -4] },
        helm: { ...orchestraBand.layers.helm, trim: [0.5, -2, -3, -2, -1.5, 0, 1] },
        tactical: { ...orchestraBand.layers.tactical, trim: [-1, 0.5, 0.5, 0, 0.5, 2.5, 2] },
        science: { ...orchestraBand.layers.science, trim: [-1.5, -1.5, 0.5, 0.5, 1, 0.5, 2] },
        engineer: { ...orchestraBand.layers.engineer, trim: [-5.5, -3.5, -0.5, 2.5, 0.5, 0.5, 1.5] },
        hull: { ...orchestraBand.layers.hull, trim: [4.5, -2.5, -4, -3.5, -4, -4, -4] },
    },

    // The trumpet plays only this song's patterns (keeping the band's end rows); the rest play the band's, with some of this song's added.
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
        // The timpani roll into each bar.
        reactor: [
            { levels: '3+', vel: 0.55, grid: '| .... .... .... 1111 |' },
        ],
        // The violins sweep up into each bar.
        science: [
            { levels: '4+', vel: 0.35, grid: '| .... .... .... 1358 |' },
        ],
        // A march's snare, then a cymbal crash on every bar, and the tenor drum filling in.
        hull: [
            { levels: '2+', drum: 'snare', vel: 0.3, grid: '| x.xo x... x.xo x... |' },
            { levels: '4+', drum: 'crash', vel: 0.4, grid: '| x... .... .... .... |' },
            { levels: '5+', drum: 'tom', vel: 0.5, grid: '| .... .... .... xxXX |' },
        ],
    },
});
