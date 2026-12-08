import { defineSong } from 'common-ui/features/music/types/Score';
import { flute } from 'content/general/music/instruments/instruments.ui';

/** Calmer and brighter, in G major. It also builds more slowly than the band does, a level every 6 bars. */
export const convoyEscort = defineSong({
    name: 'Convoy Escort',
    tempo: 108,
    key: 'G major',
    // A flute, light and calm.
    melodyPart: { instrument: flute, volume: 1 },
    buildUp: { build: 6 },

    stages: [
        { chords: 'G G G G' },
        {
            chords: 'G Em C D',
            melody: [
                '| D5--- ---- B4--- G4--- | E5--- ---- G5--- E5--- |',
                '| C5--- ---- E5--- G5--- | A5--- --F#5- D5--- ---- |',
            ],
        },
        {
            chords: 'G D Em C',
            melody: [
                '| B4--- D5--- G5--- --F#5- | F#5--- E5-D5- A4--- ---- |',
                '| B4--- E5--- G5--- F#5--- | E5--- ---- C5--- D5--- |',
            ],
        },
        {
            chords: 'Em C G D',
            melody: [
                '| G5-F#5- E5--- B4--- E5--- | G5--- E5-G5- C6--- ---- |',
                '| B5--- A5-G5- D5--- ---- | F#5--- A5--- D6--- C6--- |',
            ],
        },
        {
            chords: 'C D G G',
            melody: [
                '| E5--- G5--- C6--- ---- | D6--- C6--- A5--- ---- |',
                '| B5--- ---- D6--- ---- | D6--- B5--- G5--- ---- |',
            ],
        },
    ],

    outro: {
        chords: 'C D G',
        melody: [
            '| G5--- E5--- C6--- ---- | A5--- F#5--- D6--- ---- |',
            '| D6--- B5--- G5--- ---- |',
        ],
    },
});
