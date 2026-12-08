import { defineSong } from 'common-ui/features/music/types/Score';

/**
 * Slow and building, in D minor, on one chord progression throughout: Dm Bb F C, the chords of John Murphy's Adagio in D Minor (from Sunshine).
 * The melodies are its own. Each stage keeps the chords and gives the melody more rhythm, and more varied rhythm, than the last:
 * whole notes, then halves, then dotted quarters, then syncopated eighths, then sixteenths.
 */
export const sunward = defineSong({
    name: 'Sunward',
    tempo: 90,
    key: 'D minor',

    stages: [
        {
            chords: 'Dm Bb F C',
            melody: [
                '| A4--- ---- ---- ---- | Bb4--- ---- ---- ---- |',
                '| A4--- ---- ---- ---- | G4--- ---- ---- ---- |',
            ],
        },
        {
            chords: 'Dm Bb F C',
            melody: [
                '| D5--- ---- C5--- ---- | D5--- ---- F5--- ---- |',
                '| C5--- ---- A4--- ---- | G4--- ---- E4--- G4--- |',
            ],
        },
        {
            chords: 'Dm Bb F C',
            melody: [
                '| A4--- --D5- ---- F5--- | F5--- D5--- Bb4-D5- F5--- |',
                '| A5--- --G5- F5--- C5--- | E5--- G5--- ---- ---- |',
            ],
        },
        {
            chords: 'Dm Bb F C',
            melody: [
                '| D5-F5- --A5- ---- G5-F5- | D5--- ..D5- F5-D5- Bb4--- |',
                '| C5-A4- C5-F5- --A5- G5-F5- | E5--- --G5- ---- E5-C5- |',
            ],
        },
        {
            chords: 'Dm Bb F C',
            melody: [
                '| D5F5A5- D6--- C6-A5- F5A5D6- | D6--- Bb5-.D6 C6Bb5A5Bb5 F5--- |',
                '| C6-A5- .A5C6- F5-A5- C6--- | C6--- --G5- E5G5C6- ---- |',
            ],
        },
    ],

    // The progression once more, coming home to D minor.
    outro: {
        chords: 'Dm Bb F C Dm',
        melody: [
            '| A5--- ---- F5--- ---- | F5--- ---- D5--- ---- |',
            '| C5--- ---- F5--- ---- | E5--- ---- G5--- ---- | D5--- ---- ---- ---- |',
        ],
    },
});
