import { defineSong } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { clarinet } from '../instruments/instruments';

/**
 * A slow, hushed hunt in C minor, like a submarine battle fought in a nebula: two ships stalking each other, blind.
 * A lone clarinet rises from its low register, stage by stage, over C minor and A flat, never the dominant: the violins sigh from the ninth to the root,
 * then shiver in quick repeated notes, the trombones hold the bass and then stab, and the trumpet calls from far off, then joins the stabs.
 * It ends in C major.
 */

export const nebulaHunt = defineSong({
    name: 'Nebula Hunt',
    tempo: 84,
    key: 'C minor',
    melodyPart: { instrument: clarinet, volume: 1.1 },
    // It creeps up more slowly than the others.
    buildUp: { build: 6 },

    stages: [
        { chords: 'Cm Cm Ab Ab' },
        {
            // Low and dark, in the clarinet's lowest register.
            chords: 'Cm Ab Cm Ab',
            melody: [
                '| G3--- ---- C4--- ---- | Eb4--- ---- ---- C4--- |',
                '| G3--- ---- Eb4--- G4--- | Ab4--- ---- ---- ---- |',
            ],
        },
        {
            chords: 'Cm Fm Ab Eb',
            melody: [
                '| C4--- ---- Eb4--- G4--- | Ab4--- ---- ---- F4--- |',
                '| Eb4--- ---- C4--- Eb4--- | G4--- ---- Bb4--- ---- |',
            ],
        },
        {
            // Climbing a step a bar, F minor to C minor.
            chords: 'Fm Ab Bb Cm',
            melody: [
                '| C5--- ---- Ab4--- F4--- | Eb5--- ---- C5--- Ab4--- |',
                '| D5--- ---- F5--- ---- | G5--- ---- ---- Eb5--- |',
            ],
        },
        {
            // Up into the clarinet's bright upper register.
            chords: 'Cm Ab Fm Bb',
            melody: [
                '| G5--- ---- Eb5--- G5--- | Ab5--- ---- Eb5--- C5--- |',
                '| F5--- ---- Ab5--- C6--- | Bb5--- ---- D5--- F5--- |',
            ],
        },
    ],

    // A flat and B flat, then C major.
    outro: {
        chords: 'Ab Bb C',
        melody: ['| C5--- ---- Eb5--- Ab5--- | Bb5--- ---- F5--- D5--- | E5--- ---- ---- ---- |'],
    },

    // The band's layers, with trims that even them out for this song's patterns, key and tempo (from the Balance check story).
    layers: {
        reactor: { ...orchestraBand.layers.reactor, trim: [0.5, 4, 5, 2, 0, 1, -0.5] },
        helm: { ...orchestraBand.layers.helm, trim: [1, 0, -1, -0.5, 0.5, 2, 2.5] },
        tactical: { ...orchestraBand.layers.tactical, trim: [-3.5, -1.5, -1.5, 1, 2, 3.5, 4.5] },
        science: { ...orchestraBand.layers.science, trim: [-4.5, -2, 0.5, 1.5, 3, 6, 8.5] },
        engineer: { ...orchestraBand.layers.engineer, trim: [-4.5, -2.5, -0.5, 2, 3, 5.5, 7] },
        hull: { ...orchestraBand.layers.hull, trim: [4.5, 0.5, -1, 0, 1, 1, 1] },
    },

    // The violins, trumpet and trombones play only this song's patterns (keeping the band's end rows); the harp, timpani and percussion play the band's.
    replaceRows: { science: '0+', tactical: '0+', engineer: '0+' },
    rows: {
        // The violins: a long sigh from the ninth down to the root, then a shiver of quick repeated notes over it, rising with intensity.
        science: [
            { levels: '1-2', vel: 0.4, grid: '| 9--- ---- ---- ---- | 8--- ---- ---- ---- |' },
            { levels: '2', vel: 0.36, grid: '| .... .... .... .... | .... .... 5--- ---- |' },
            { levels: '3-5', vel: 0.4, grid: '| 9--- ---- 8--- ---- |' },
            { levels: '3', vel: 0.24, grid: '| 5555 5555 5555 5555 |' },
            { levels: '4', vel: 0.26, grid: '| 5555 5555 3333 3333 |' },
            { levels: '5', vel: 0.28, grid: '| 5858 5858 5858 3535 |' },
            { levels: '6+', vel: 0.32, grid: '| 8585 9595 8585 9535 |' },
            { levels: '6+', vel: 0.4, grid: '| 3--- ---- 5--- 8--- |' },
        ],
        // The trumpet: a call from far off, then stabs, with the trombones.
        tactical: [
            { levels: '1', vel: 0.4, grid: '| .... .... .... .... | 5--- ---- ---- ---- |' },
            { levels: '2', vel: 0.45, grid: '| 5--- ---- ---- ---- | .... .... 8--- ---- |' },
            { levels: '3', vel: 0.55, grid: '| 8... ..8. 8--- ---- | .... .... .... .... |' },
            { levels: '4', vel: 0.6, grid: '| 8... ..8. 8--- ---- | .... .... 9--- 8--- |' },
            { levels: '5', vel: 0.65, grid: '| 8... ..8. 8... 9... | 8--- ---- ..5. 8--- |' },
            { levels: '6', vel: 0.7, grid: '| 8.88 ..8. 8... 9... | 8--- ..5. 8--- ---- |' },
            { levels: '7', vel: 0.75, grid: '| 8.88 ..8. 8.88 9-8- | 8--- ..5. 9--- 8--- |' },
        ],
        // The trombones: a held bass, then the stabs.
        engineer: [
            { levels: '1-2', vel: 0.5, grid: '| 1--- ---- ---- ---- |' },
            { levels: '3', vel: 0.55, grid: '| 1--- ---- ---- ..1- |' },
            { levels: '4-5', vel: 0.6, grid: '| 1... ..1. 1... .... | 1... ..1. 1--- ---- |' },
            { levels: '6+', vel: 0.65, grid: '| 1..1 ..1. 1... 5... | 1..1 ..1. 8--- ---- |' },
        ],
    },
});
