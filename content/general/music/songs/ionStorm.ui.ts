import { defineSong } from 'common-ui/features/music/types/Score';
import { oboe, percussion } from 'content/general/music/instruments/instruments.ui';

/** Faster, in E minor, with its own hull percussion. */
export const ionStorm = defineSong({
    name: 'Ion Storm',
    tempo: 118,
    key: 'E minor',
    // An oboe, which cuts through the busiest of the songs.
    melodyPart: { instrument: oboe, volume: 0.85 },

    stages: [
        { chords: 'Em Em Em Em' },
        {
            chords: 'Em C Em C',
            melody: [
                '| B4--- ---- A4--- G4--- | E4--- ---- ---- .... |',
                '| B4--- ---- D5--- B4--- | C5--- ---- G4--- ---- |',
            ],
        },
        {
            chords: 'Em C G D',
            melody: [
                '| E5-D5- B4--- G4-A4- B4--- | C5--- B4-A4- G4--- E4--- |',
                '| D5--- B4-D5- G5--- --F#5- | A4--- D5--- F#5--- A5--- |',
            ],
        },
        {
            // B is B major here, though the key would make it B minor.
            chords: 'Em D C B',
            melody: [
                '| G5--- F#5-E5- B4--- ---- | A4-B4- C5-D5- F#5--- ---- |',
                '| E5--- D5-C5- G4--- ---- | F#5--- D#5--- B4--- ---- |',
            ],
        },
        {
            chords: 'C D Em Em',
            melody: [
                '| E5--- G5--- C6--- ---- | D6--- A5--- F#5--- ---- |',
                '| G5--- B5--- E6--- ---- | D6--- B5--- G5--- ---- |',
            ],
        },
    ],

    outro: {
        chords: 'C D E',
        melody: [
            '| E5--- G5--- C6--- B5--- | A5--- F#5--- D5--- F#5--- |',
            '| G#5--- B5--- E6--- ---- |',
        ],
    },

    layers: {
        // A more driving hull than the band's.
        hull: {
            voice: 'drums',
            instrument: percussion,
            reverb: 0.08,
            volume: 1.1,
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
            damage: [
                { above: 20, beat: '2', change: 'shift', semitones: 5 },
                { above: 35, beat: '3', change: 'drop' },
                { above: 50, beat: '4', change: 'stutter' },
                { above: 65, beat: '2+', change: 'stutter' },
                { above: 80, beat: '3+', change: 'shift', semitones: -7 },
            ],
        },
    },
});
