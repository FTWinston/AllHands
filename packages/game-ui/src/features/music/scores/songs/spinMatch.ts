import { defineSong, type PatternRow, type StageRange } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { trombone } from '../instruments/instruments';

/**
 * Tense and epic, in A minor, for a desperate manoeuvre: matching a tumbling ship's spin to dock with it.
 * In the manner of a big film score's set piece, with music all its own: a relentless string pulse on one note, E,
 * under a slow brass chorale that climbs in sequence from stage to stage, while the harmony shifts beneath the pulse.
 * The pulse quickens with the violins' intensity; at the top of the harp's, it sweeps up in chromatic runs into each chord.
 */

/** Where the harp (an octave up) plays each chord's root, so its runs land on it. */
const harpRoots: Readonly<Record<string, number>> = { Am: 69, C: 72, Dm: 74, E: 76, F: 77, G: 79 };

const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const noteName = (midi: number) => `${noteNames[midi % 12]}${Math.floor(midi / 12) - 1}`;

/** A chromatic run of semiquavers, up to the note before `target`, so that the next bar's downbeat lands on it. */
const runUpTo = (target: number, count: number) => Array.from({ length: count }, (_, i) => noteName(target - count + i)).join('');

/**
 * The harp's busiest patterns, at intensities 5 to 7, for a stage's chords: an arpeggio, then a chromatic run into the next bar's root,
 * of a beat at 5, two at 6, and three (a whole octave) at 7.
 */
function harpRuns(stages: StageRange, chords: string): PatternRow[] {
    const names = chords.split(' ');
    const grid = (bar: (next: number) => string) => `${names.map((_, i) => `| ${bar(harpRoots[names[(i + 1) % names.length]])} `).join('')}|`;
    return [
        { levels: '5', stages, vel: 0.45, grid: grid(next => `1358 5358 1358 ${runUpTo(next, 4)}`) },
        { levels: '6', stages, vel: 0.47, grid: grid(next => `1358 8531 ${runUpTo(next, 8)}`) },
        { levels: '7', stages, vel: 0.5, grid: grid(next => `1358 ${runUpTo(next, 12)}`) },
    ];
}

const stageChords = ['Am Am F F', 'Am F Dm E', 'Am F Dm E', 'F G Am E', 'Dm E F E'];

export const spinMatch = defineSong({
    name: 'Spin Match',
    tempo: 126,
    key: 'A minor',
    // Trombones, an octave down, playing each note as a chord with the two chord notes under it: a brass chorale.
    melodyPart: { instrument: trombone, octave: -1, chordNotes: 2, volume: 0.7 },

    stages: [
        {
            // Holding E, the pulse's note, which turns the F chords into F major sevenths.
            chords: stageChords[0],
            melody: ['| E4--- ---- ---- ---- | ---- ---- ---- ---- | E4--- ---- ---- ---- | ---- ---- ---- ---- |'],
        },
        {
            // The chorale starts, leaning on G#, the leading note, over E.
            chords: stageChords[1],
            melody: [
                '| A4--- ---- ---- ---- | A4--- ---- ---- ---- | A4--- ---- ---- ---- | G#4--- ---- ---- ---- |',
                '| C5--- ---- ---- ---- | C5--- ---- ---- ---- | D5--- ---- ---- ---- | B4--- ---- ---- ---- |',
            ],
        },
        {
            // Higher, then moving on the third beat of every bar.
            chords: stageChords[2],
            melody: [
                '| E5--- ---- ---- ---- | F5--- ---- ---- ---- | F5--- ---- ---- ---- | E5--- ---- ---- ---- |',
                '| E5--- ---- C5--- ---- | F5--- ---- A5--- ---- | F5--- ---- D5--- ---- | E5--- ---- G#5--- ---- |',
            ],
        },
        {
            // Climbing a step a bar over F G Am, then held on the dominant.
            chords: stageChords[3],
            melody: [
                '| A4--- ---- ---- ---- | B4--- ---- ---- ---- | C5--- ---- ---- ---- | B4--- ---- ---- ---- |',
                '| F5--- ---- ---- ---- | G5--- ---- ---- ---- | A5--- ---- ---- ---- | G#5--- ---- ---- ---- |',
            ],
        },
        {
            // Swaying between Dm, E and F without coming home, the chorale climbing through it.
            chords: stageChords[4],
            melody: [
                '| F5--- ---- ---- ---- | G#5--- ---- ---- ---- | A5--- ---- ---- ---- | B5--- ---- ---- ---- |',
                '| D5--- ---- F5--- ---- | E5--- ---- G#5--- ---- | F5--- ---- A5--- ---- | G#5--- ---- B5--- ---- |',
            ],
        },
    ],

    // Docked: home to A minor at last.
    outro: {
        chords: 'F E Am',
        melody: ['| A5--- ---- ---- ---- | G#5--- ---- ---- ---- | A5--- ---- ---- ---- |'],
    },

    // The band's timpani ring louder in A than in the other songs' keys: turned down to sit as far back as they do there.
    layers: { reactor: { ...orchestraBand.layers.reactor, volume: 1.6 } },

    // The harp and violins play only this song's patterns, in every stage (keeping the band's end rows).
    replaceRows: { helm: '0+', science: '0+' },
    rows: {
        // The harp: the band's arpeggios, then chromatic runs once it's intense.
        helm: [
            { levels: '1', vel: 0.4, grid: '| 1-.. .... 5-.. .... |' },
            { levels: '2', vel: 0.45, grid: '| 1-.. 5-.. 8-.. 5-.. |' },
            { levels: '3', vel: 0.45, grid: '| 1.3. 5.8. 5.3. 1.5. |' },
            { levels: '4', vel: 0.45, grid: '| 1.35 8.53 1.35 8.53 |' },
            ...stageChords.flatMap((chords, stage) => harpRuns(`${stage}`, chords)),
        ],
        // The violins' pulse, always on E: crotchets, then quavers, leaping octaves, then semiquavers, with a soaring line on top at the very highest.
        science: [
            { levels: '1', vel: 0.5, grid: '| E5-.. E5-.. E5-.. E5-.. |' },
            { levels: '2', vel: 0.42, grid: '| E5.E5. E5.E5. E5.E5. E5.E5. |' },
            { levels: '3', vel: 0.4, grid: '| E5.E6. E5.E6. E5.E6. E5.E6. |' },
            { levels: '4', vel: 0.4, grid: '| E5E5E5E5 E5E5E5E5 E5E5E5E5 E5E5E5E5 |' },
            { levels: '5', vel: 0.42, grid: '| E5E5E6E5 E5E5E6E5 E5E5E6E5 E5E5E6E5 |' },
            { levels: '6+', vel: 0.53, grid: '| E5E6E5E6 E5E6E5E6 E5E6E5E6 E5E6E5E6 |' },
            { levels: '7', vel: 0.45, octave: 1, grid: '| 1--- ---- 3--- 5--- |' },
        ],
        // A soft tick on every beat while the ships line up, giving way to the snare once the hull's own patterns bring it in.
        hull: [
            { levels: '1-2', stages: '0-2', drum: 'hat', vel: 0.12, grid: '| x... x... x... x... |' },
        ],
        // The timpani roll through the last bar of each round in the last stage, into the next.
        reactor: [
            { levels: '3+', stages: '4', vel: 0.4, grid: '| .... .... .... .... | .... .... .... .... | .... .... .... .... | 1111 1111 1111 1111 |' },
        ],
    },
});
