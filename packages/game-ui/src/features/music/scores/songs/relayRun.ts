import { defineSong } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { percussion, trombone } from '../instruments/instruments';

/**
 * Driving and determined, in E minor, with its own hull percussion. Its harmony brightens rather than darkens: E minor moves to C, and to A major,
 * whose C# lifts it (the Dorian mode's sixth). The violins drive in a 3+3+2 rhythm over a steady stream of semiquavers, which the trumpet and trombones
 * punch along with, and the trombones' melody calls in long notes, a fifth at a time. It ends in E major.
 */

export const relayRun = defineSong({
    name: 'Relay Run',
    tempo: 120,
    key: 'E minor',
    // Trombones, an octave down, playing each melody note as a chord with the two chord notes under it: a brass call.
    melodyPart: { instrument: trombone, octave: -1, chordNotes: 2, lead: 4, volume: 0.52 },

    stages: [
        { chords: 'Em Em C C' },
        {
            // A call up a fifth, twice, the second time answered by the A chord's C#.
            chords: 'Em C Em A',
            melody: [
                '| E4--- ---- B4--- ---- | C5--- ---- G4--- ---- |',
                '| E4--- ---- B4--- ---- | C#5--- ---- E5--- ---- |',
            ],
        },
        {
            chords: 'Em C A D',
            melody: [
                '| B4--- ---- E5--- ---- | G5--- ---- E5--- ---- |',
                '| E5--- ---- C#5--- ---- | D5--- ---- F#5--- ---- |',
            ],
        },
        {
            // Rising a step a chord, C, D, E minor, then the lift to A.
            chords: 'C D Em A',
            melody: [
                '| E5--- ---- G5--- ---- | F#5--- ---- D5--- F#5--- |',
                '| G5--- ---- E5--- B4--- | C#5--- ---- E5--- ---- |',
            ],
        },
        {
            chords: 'Em C A D',
            melody: [
                '| B4--- ---- E5--- G5--- | G5--- ---- E5--- C5--- |',
                '| A4--- ---- C#5--- E5--- | F#5--- ---- D5--- A4--- |',
            ],
        },
    ],

    // C and D, then E major.
    outro: {
        chords: 'C D E',
        melody: ['| E5--- ---- G5--- ---- | F#5--- ---- D5--- F#5--- | E5--- ---- ---- ---- |'],
    },

    // The violins, trumpet and trombones play only this song's patterns (keeping the band's end rows); the harp and timpani play the band's.
    replaceRows: { science: '0+', tactical: '0+', engineer: '0+' },
    rows: {
        // The violins: the 3+3+2 rhythm, then a stream of semiquavers under it, with the accents on the rhythm, climbing with intensity.
        science: [
            { levels: '1', vel: 0.45, grid: '| 1..1 ..1. .... .... |' },
            { levels: '2', vel: 0.42, grid: '| 1..1 ..1. 1..1 ..1. |' },
            { levels: '3', vel: 0.42, grid: '| 1..5 ..1. 1..5 ..8. |' },
            { levels: '4', vel: 0.28, grid: '| 1111 1111 1111 1111 |' },
            { levels: '4', vel: 0.36, grid: '| 5..5 ..5. 5..5 ..5. |' },
            { levels: '5', vel: 0.3, grid: '| 1515 1515 1515 1515 |' },
            { levels: '5', vel: 0.38, grid: '| 8..8 ..8. 8..8 ..8. |' },
            { levels: '6+', vel: 0.32, grid: '| 1585 1585 1585 1585 |' },
            { levels: '6+', vel: 0.4, octave: 1, grid: '| 1..1 ..1. 1..1 ..1. |' },
            { levels: '7', vel: 0.42, octave: 1, grid: '| 5--- ---- 3--- ---- |' },
        ],
        // The trumpet: long notes at first, then punching the rhythm and holding, and answering itself at the top.
        tactical: [
            { levels: '1', vel: 0.4, grid: '| 5--- ---- ---- ---- |' },
            { levels: '2', vel: 0.5, grid: '| 5--- ---- 8--- ---- |' },
            { levels: '3', vel: 0.55, grid: '| 8--- ---- ..8- 9--- |' },
            { levels: '4', vel: 0.6, grid: '| 8..8 ..8- ---- ---- |' },
            { levels: '5', vel: 0.65, grid: '| 8..8 ..8- ---- 9-8- |' },
            { levels: '6', vel: 0.7, grid: '| 8..8 ..8- 8..8 ..9- |' },
            { levels: '7', vel: 0.75, grid: '| 8..8 ..8- 8..9 ..8- | 9..9 ..9- 8--- ---- |' },
        ],
        // The trombones: the bass on the rhythm, filling in as they're powered up.
        engineer: [
            { levels: '1-2', vel: 0.5, grid: '| 1--- ---- 1--- ---- |' },
            { levels: '3', vel: 0.55, grid: '| 1..1 ..1. 1--- ---- |' },
            { levels: '4-5', vel: 0.6, grid: '| 1..1 ..1. 1..1 ..1. |' },
            { levels: '6+', vel: 0.65, grid: '| 1..1 ..1. 1..1 ..5. |' },
        ],
    },

    // The band's layers, with trims that even them out for this song's patterns, key and tempo (from the Balance check story),
    // and a more driving hull than the band's.
    layers: {
        reactor: { ...orchestraBand.layers.reactor, trim: [-2, 0.5, -0.5, -1, -3, -2.5, -4.5] },
        helm: { ...orchestraBand.layers.helm, trim: [0, -1.5, -2, -2, -1.5, 0, 1.5] },
        tactical: { ...orchestraBand.layers.tactical, trim: [-3, -3.5, -1.5, -0.5, 1, 3.5, 4] },
        science: { ...orchestraBand.layers.science, trim: [-1, 1.5, 2.5, 1, 2.5, 3.5, 4] },
        engineer: { ...orchestraBand.layers.engineer, trim: [-5.5, -2.5, 0, 1, 3.5, 4.5, 6.5] },
        hull: {
            voice: 'drums',
            instrument: percussion,
            reverb: 0.08,
            volume: 1.1,
            trim: [3.5, -5.5, -4.5, -2.5, -3.5, -3.5, -3.5],
            cards: false,
            rows: [
                { levels: '1+', drum: 'kick', grid: '| X... ..x. X... .... |' },
                { levels: '2+', drum: 'hat', vel: 0.5, grid: '| x.x. x.x. x.x. x.x. |' },
                { levels: '3+', drum: 'snare', grid: '| .... X... .... X... |' },
                { levels: '4+', drum: 'tom', grid: '| .... .... .... ..xx |' },
                { levels: '5+', drum: 'kick', grid: '| .... .... ..x. ..x. |' },
                { levels: '5+', drum: 'hat', vel: 0.5, grid: '| .o.o .o.o .o.o .o.o |' },
                { levels: '5+', drum: 'open', grid: '| ..x. .... ..x. .... |' },
                { levels: '6+', drum: 'snare', grid: '| .... .... .... .ooX |' },
                { levels: '7', drum: 'crash', grid: '| x... .... .... .... |' },
                { levels: 'end', drum: 'kick', grid: '| X... .... .... .... |' },
                { levels: 'end', drum: 'crash', grid: '| X... .... .... .... |' },
            ],
        },
    },
});
