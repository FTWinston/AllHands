import { defineSong } from 'common-ui/features/music/types/Score';

/**
 * Slow and building, in E minor, on one chord progression throughout: Em C G D, the chords of John Murphy's Adagio in D Minor (from Sunshine).
 * Its melodies and rhythms are its own. Each stage keeps the chords and adds rhythm: a steady pulse that gets quicker,
 * long held lines over it, then syncopation and a driving bass. Its melody goes from whole notes to halves, dotted quarters,
 * syncopated eighths and sixteenths.
 */
export const sunward = defineSong({
    name: 'Sunward',
    tempo: 90,
    key: 'E minor',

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

    // Added to every band's own patterns, so the rhythm builds from stage to stage as well as with intensity.
    rows: {
        // The pulse, from the start: eighths on the root, then rocking to the fifth, then sixteenths.
        helm: [
            { levels: '1+', stages: '0-1', vel: 0.4, grid: '| 1.1. 1.1. 1.1. 1.1. |' },
            { levels: '1+', stages: '2-3', vel: 0.42, grid: '| 1.5. 1.5. 1.5. 3.5. |' },
            { levels: '1+', stages: '4+', vel: 0.38, grid: '| 1515 1515 1515 3535 |' },
        ],
        // Long held lines over the pulse, then off-beat stabs pushing against it.
        science: [
            { levels: '2+', stages: '1+', vel: 0.4, grid: '| 5--- ---- ---- ---- | 3--- ---- ---- ---- |' },
            { levels: '3+', stages: '3+', vel: 0.35, octave: 1, grid: '| .... ..1- ---- ..1- |' },
        ],
        // A driving bass for the last stage.
        engineer: [
            { levels: '2+', stages: '4+', vel: 0.45, grid: '| 1.1. 1.1. 1.1. 1.1. |' },
        ],
    },
});
