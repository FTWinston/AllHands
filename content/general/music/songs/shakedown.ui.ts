import { defineSong } from 'common-ui/features/music/types/Score';
import { clarinet } from 'content/general/music/instruments/instruments.ui';

export const shakedown = defineSong({
    name: 'Shakedown',
    tempo: 100,
    key: 'D minor',
    // A clarinet, dark and wary in D minor.
    melodyPart: { instrument: clarinet, volume: 1 },

    // Encounter progress: each stage's chords (one per bar), then its melody.
    stages: [
        { chords: 'Dm Dm Dm Dm' },
        {
            chords: 'Dm Dm Bb Bb',
            melody: [
                '| A4--- --G4- F4--- ---- | D4--- ---- ---- --.. |',
                '| Bb4--- --A4- F4--- ---- | G4--- F4--- ---- ---- |',
            ],
        },
        {
            chords: 'Dm Bb F C',
            melody: [
                '| D5--- C5-A4- F4--- A4--- | Bb4--- --A4- G4--- F4--- |',
                '| F4--- --A4- C5--- D5--- | C5--- ---- A4--- E4--- |',
            ],
        },
        {
            chords: 'Dm Gm Bb C',
            melody: [
                '| D5-F5- A5--- F5-D5- F5--- | G5--- --F5- D5--- Bb4--- |',
                '| F5--- D5-Bb4- D5--- F5--- | E5--- C5--- E5--- G5--- |',
            ],
        },
        {
            chords: 'Bb C F F',
            melody: [
                '| D5--- F5--- Bb5--- ---- | A5--- G5--- C6--- ---- |',
                '| C6--- ---- A5--- ---- | F5--- ---- ---- ---- |',
            ],
        },
    ],

    // D here is D major, a brighter last chord.
    outro: {
        chords: 'Bb C D',
        melody: ['| F5--- D5--- Bb4--- D5--- | E5--- G5--- C6--- ---- | D6--- ---- ---- ---- |'],
    },
});
