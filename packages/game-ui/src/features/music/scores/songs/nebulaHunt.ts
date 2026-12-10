import { defineSong } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { clarinet, percussion } from '../instruments/instruments';

/**
 * A tense, driving hunt in C minor at 132 bpm, like a submarine battle fought in a nebula: two ships stalking each other, blind, then striking.
 * The trombones stalk on a syncopated ostinato, with low drums, the harp picking it out above, and the violins run up and down the chord, quicker and wider.
 * The trumpet stabs off the beat. Over it, the clarinet hunts in short, insistent figures, a note struck twice then leaping, climbing stage by stage.
 * Its chords circle C minor and A flat, never reaching the dominant, so nothing settles, until it ends in C major.
 */

export const nebulaHunt = defineSong({
    name: 'Nebula Hunt',
    tempo: 132,
    key: 'C minor',
    melodyPart: { instrument: clarinet, volume: 1.1 },

    stages: [
        { chords: 'Cm Cm Ab Ab' },
        {
            // Low, in the clarinet's dark lowest register: a note struck twice, then up.
            chords: 'Cm Ab Cm Ab',
            melody: [
                '| C4.C4. Eb4--- ---- .... | C4.C4. Eb4--- Ab4--- ---- |',
                '| G4.G4. C5--- ---- .... | Ab4.Ab4. C5--- Eb5--- ---- |',
            ],
        },
        {
            chords: 'Cm Fm Ab Eb',
            melody: [
                '| C5.C5. Eb5-C5- G4--- ---- | F4.F4. Ab4-C5- F5--- ---- |',
                '| Eb5.Eb5. C5-Ab4- Eb5--- ---- | G5--- Eb5--- Bb4--- G4--- |',
            ],
        },
        {
            // Climbing a step a bar, F minor to C minor.
            chords: 'Fm Ab Bb Cm',
            melody: [
                '| F5.F5. Ab5-F5- C5--- ---- | Eb5.Eb5. Ab5-Eb5- C6--- ---- |',
                '| D5.D5. F5-Bb5- D6--- ---- | Eb6--- G5--- Eb5--- G5--- |',
            ],
        },
        {
            // Up into the clarinet's bright, piercing top.
            chords: 'Cm Ab Fm Bb',
            melody: [
                '| G5.G5. Eb6-G5- Eb6--- ---- | Ab5.Ab5. C6-Ab5- Eb6--- ---- |',
                '| F5.F5. Ab5-C6- F6--- ---- | D6.D6. F6-D6- Bb5--- ---- |',
            ],
        },
    ],

    // A flat and B flat, then C major.
    outro: {
        chords: 'Ab Bb C',
        melody: ['| C5.C5. Eb5-Ab5- C6--- ---- | D6.D6. F6-D6- Bb5--- ---- | E6--- ---- ---- ---- |'],
    },

    // The band's layers, with trims that even them out for this song's patterns, key and tempo (from the Balance check story),
    // and low, driving drums for the hull.
    layers: {
        reactor: { ...orchestraBand.layers.reactor, trim: [0, 3, 2.5, 1, -2, -2, -2] },
        helm: { ...orchestraBand.layers.helm, trim: [-4.5, -1.5, 0.5, 1.5, 2, 3, 6.5] },
        tactical: { ...orchestraBand.layers.tactical, trim: [-1.5, -1.5, 0.5, 1, 2, 3, 3.5] },
        science: { ...orchestraBand.layers.science, trim: [-1, 0, 1.5, 2.5, 4, 5, 7.5] },
        engineer: { ...orchestraBand.layers.engineer, trim: [-3.5, -2, 0, 0, 0, 2, 4] },
        hull: {
            voice: 'drums',
            instrument: percussion,
            reverb: 0.25,
            volume: 1.3,
            trim: [-2, -0.5, 0.5, 2.5, 2, 2, 2],
            cards: false,
            rows: [
                { levels: '1+', drum: 'tom', vel: 0.6, grid: '| x..x ..x. .... .... |' },
                { levels: '2+', drum: 'kick', vel: 0.7, grid: '| x... .... x... .... |' },
                { levels: '3+', drum: 'tom', vel: 0.55, grid: '| .... .... x..x ..x. |' },
                { levels: '3+', drum: 'snare', vel: 0.3, grid: '| .... x... .... x... |' },
                { levels: '4+', drum: 'snare', vel: 0.3, grid: '| .... .... .... ..oo |' },
                { levels: '5+', drum: 'kick', vel: 0.6, grid: '| ..x. ..x. ..x. .... |' },
                { levels: '5+', drum: 'open', vel: 0.35, grid: '| x... .... .... .... |' },
                { levels: '6+', drum: 'snare', vel: 0.35, grid: '| .... .... ..oo xxxx |' },
                { levels: '7', drum: 'crash', vel: 0.5, grid: '| x... .... .... .... |' },
                { levels: 'end', drum: 'kick', grid: '| X... .... .... .... |' },
                { levels: 'end', drum: 'crash', grid: '| X... .... .... .... |' },
            ],
        },
    },

    // The harp, violins, trumpet and trombones play only this song's patterns (keeping the band's end rows); the timpani play the band's.
    replaceRows: { helm: '0+', science: '0+', tactical: '0+', engineer: '0+' },
    rows: {
        // The harp picks out the stalking rhythm, an octave over the trombones, filling in with the fifth.
        helm: [
            { levels: '1-2', vel: 0.42, grid: '| 1..1 ..1. .... .... |' },
            { levels: '3-4', vel: 0.42, grid: '| 1..1 ..1. 5..5 ..5. |' },
            { levels: '5+', vel: 0.42, grid: '| 1..1 ..1. 5..5 ..8. |' },
            { levels: '6+', vel: 0.38, grid: '| .... .... .... 1358 |' },
        ],
        // The violins: a held, uneasy ninth, then running up and down the chord, quicker and wider with intensity.
        science: [
            { levels: '1', vel: 0.4, grid: '| 5--- ---- ---- ---- | 9--- ---- 8--- ---- |' },
            { levels: '2', vel: 0.28, grid: '| 5555 5555 5555 5555 |' },
            { levels: '3', vel: 0.3, grid: '| 1358 5358 1358 5358 |' },
            { levels: '4', vel: 0.3, grid: '| 1358 9853 1358 9853 |' },
            { levels: '5+', vel: 0.32, grid: '| 1358 9853 1358 9853 | 1358 9853 8585 9595 |' },
            { levels: '6+', vel: 0.4, grid: '| 8--- ---- 9--- 8--- |' },
        ],
        // The trumpet stabs off the beat, more often with intensity, then answers itself.
        tactical: [
            { levels: '1', vel: 0.45, grid: '| .... .... .... .... | .... .... ..8- ---- |' },
            { levels: '2', vel: 0.5, grid: '| .... .... ..8. 8--- |' },
            { levels: '3', vel: 0.55, grid: '| 8... ..8. .... 8--- |' },
            { levels: '4', vel: 0.6, grid: '| 8... ..8. ..8. 8--- |' },
            { levels: '5', vel: 0.65, grid: '| 8... ..8. ..8. 9-8- |' },
            { levels: '6', vel: 0.7, grid: '| 8.8. ..8. ..8. 9-8- | 8... ..8. 8.8. 8--- |' },
            { levels: '7', vel: 0.75, grid: '| 8.88 ..8. ..8. 9-8- | 8.88 ..8. 8.8. 9--- |' },
        ],
        // The trombones stalk, on the beat and off it, filling in as they're powered up.
        engineer: [
            { levels: '1', vel: 0.5, grid: '| 1.1. .... 1.1. .... |' },
            { levels: '2', vel: 0.55, grid: '| 1.1. ..1. 1.1. .... |' },
            { levels: '3', vel: 0.55, grid: '| 1.1. ..1. 1.1. ..1. |' },
            { levels: '4', vel: 0.6, grid: '| 1.1. ..1. 1.1. 5.1. |' },
            { levels: '5', vel: 0.65, grid: '| 1.11 ..1. 1.11 5.1. |' },
            { levels: '6+', vel: 0.7, grid: '| 1.11 ..1. 1.11 5.8. | 1.11 ..1. 1.11 5.5. |' },
        ],
    },
});
