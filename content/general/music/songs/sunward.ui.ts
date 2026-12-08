import { defineSong } from 'common-ui/features/music/types/Score';
import { cellos } from 'content/general/music/instruments/instruments.ui';

/**
 * Slow and building, in E minor, on one chord progression throughout: Em C G D, the chords of John Murphy's Adagio in D Minor (from Sunshine).
 * Its melodies and rhythms are its own. At the same intensity, each stage gets more exciting: the rhythm moves from section to section,
 * more of them join in, and the melody goes from whole notes to halves, dotted quarters, syncopated eighths and sixteenths.
 */
export const sunward = defineSong({
    name: 'Sunward',
    tempo: 90,
    key: 'E minor',
    // Cellos, an octave down, playing each melody note as a chord with the two chord notes under it.
    melodyPart: { instrument: cellos, octave: -1, chordNotes: 2, volume: 0.73 },

    stages: [
        {
            chords: 'Em C G D',
            melody: [
                '| B4--- ---- ---- ---- | C5--- ---- ---- ---- |',
                '| B4--- ---- ---- ---- | A4--- ---- ---- ---- |',
            ],
        },
        {
            chords: 'Em C G D',
            melody: [
                '| E5--- ---- D5--- ---- | E5--- ---- G5--- ---- |',
                '| D5--- ---- B4--- ---- | A4--- ---- F#4--- A4--- |',
            ],
        },
        {
            chords: 'Em C G D',
            melody: [
                '| B4--- --E5- ---- G5--- | G5--- E5--- C5-E5- G5--- |',
                '| B5--- --A5- G5--- D5--- | F#5--- A5--- ---- ---- |',
            ],
        },
        {
            chords: 'Em C G D',
            melody: [
                '| E5-G5- --B5- ---- A5-G5- | E5--- ..E5- G5-E5- C5--- |',
                '| D5-B4- D5-G5- --B5- A5-G5- | F#5--- --A5- ---- F#5-D5- |',
            ],
        },
        {
            chords: 'Em C G D',
            melody: [
                '| E5G5B5- E6--- D6-B5- G5B5E6- | E6--- C6-.E6 D6C6B5C6 G5--- |',
                '| D6-B5- .B5D6- G5-B5- D6--- | D6--- --A5- F#5A5D6- ---- |',
            ],
        },
    ],

    // The progression once more, coming home to E minor.
    outro: {
        chords: 'Em C G D Em',
        melody: [
            '| B5--- ---- G5--- ---- | G5--- ---- E5--- ---- |',
            '| D5--- ---- G5--- ---- | F#5--- ---- A5--- ---- | E5--- ---- ---- ---- |',
        ],
    },

    // Added to the band's own patterns. At the same intensity, each stage hands the rhythm to another section and adds to the excitement:
    // 0, the helm's pulse under held strings; 1, the bass's 3+3+2 while the helm holds; 2, a string ostinato, the reactor's stabs and a kick;
    // 3, tactical stabs and a backbeat under soaring strings; 4, everything driving, with a fill into every fourth bar.
    rows: {
        helm: [
            { levels: '1+', stages: '0', vel: 0.42, grid: '| 1.1. 1.1. 1.1. 1.1. |' },
            { levels: '1+', stages: '1', vel: 0.35, grid: '| 1--- ---- 5--- ---- |' },
            { levels: '1+', stages: '2', vel: 0.32, grid: '| 1.1. 1.1. 1.1. 1.1. |' },
            { levels: '1+', stages: '3', vel: 0.36, grid: '| 1515 1515 1515 3535 |' },
            { levels: '1+', stages: '4', vel: 0.38, grid: '| 1585 1585 1585 3585 |' },
        ],
        science: [
            { levels: '1+', stages: '0-1', vel: 0.4, grid: '| 5--- ---- ---- ---- | 3--- ---- ---- ---- |' },
            { levels: '1+', stages: '2', vel: 0.38, grid: '| 5383 5383 5383 5383 |' },
            { levels: '1+', stages: '3', vel: 0.42, octave: 1, grid: '| 1--- ---- ---- ---- | 3--- ---- 5--- ---- |' },
            { levels: '1+', stages: '4', vel: 0.38, grid: '| 5383 5383 5383 8535 |' },
        ],
        engineer: [
            { levels: '1+', stages: '1', vel: 0.48, grid: '| 1..1 ..1. 1..1 ..1. |' },
            { levels: '1+', stages: '3', vel: 0.45, grid: '| 1.1. 1.1. 1.1. 1.1. |' },
            { levels: '1+', stages: '4', vel: 0.48, grid: '| 1.1. 1.8. 1.1. 1.8. |' },
        ],
        reactor: [
            { levels: '1+', stages: '2', vel: 0.4, grid: '| 1..1 ..1. .... .... |' },
            { levels: '1+', stages: '3+', vel: 0.45, grid: '| 1..1 ..1. 1..1 ..1. |' },
        ],
        tactical: [
            { levels: '1+', stages: '3+', vel: 0.4, grid: '| 5..5 ..5. 5..5 ..5. |' },
        ],
        hull: [
            { levels: '1+', stages: '2', drum: 'kick', vel: 0.5, grid: '| x... .... x... .... |' },
            { levels: '1+', stages: '3+', drum: 'kick', vel: 0.55, grid: '| x... ..x. x... ..x. |' },
            { levels: '1+', stages: '3+', drum: 'snare', vel: 0.45, grid: '| .... x... .... x... |' },
            { levels: '1+', stages: '4', drum: 'tom', vel: 0.45, grid: '| .... .... .... .... | .... .... .... .... | .... .... .... .... | x.x. x.x. .... .... |' },
            { levels: '1+', stages: '4', drum: 'snare', vel: 0.4, grid: '| .... .... .... .... | .... .... .... .... | .... .... .... .... | .... .... oooo xxxX |' },
            { levels: '1+', stages: '4', drum: 'crash', vel: 0.45, grid: '| x... .... .... .... | .... .... .... .... | .... .... .... .... | .... .... .... .... |' },
        ],
    },
});
