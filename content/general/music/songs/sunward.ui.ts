import { defineSong, type Intensity, type PatternRow, type StageRange } from 'common-ui/features/music/types/Score';
import { cellos } from 'content/general/music/instruments/instruments.ui';

/**
 * Slow and building, in E minor, on one chord progression throughout: Em C G D, the chords of John Murphy's Adagio in D Minor (from Sunshine).
 * Its melodies and rhythms are its own. The cellos hold the same broad chords in every stage, moving between octaves, with colour on top later on.
 * At the same intensity, each stage gets more exciting: a figure of two alternating notes passes from the harp to the violins and trumpet,
 * the rhythm moves from section to section, and more of them join in.
 */

/** The figure: two notes of each chord in turn, a pair for each bar: B and G over E minor, C and G over C, B and G over G, A and F# over D. */
const pairs = [['B4', 'G4'], ['C5', 'G4'], ['B4', 'G4'], ['A4', 'F#4']] as const;

/** The same note, an octave up. */
const up = (note: string) => note.replace(/\d$/, octave => String(Number(octave) + 1));

/** The figure's 4 bars, one for each chord, each written from its pair of notes. */
const figure = (bar: (high: string, low: string) => string) => `${pairs.map(([high, low]) => `| ${bar(high, low)} `).join('')}|`;

/** One row for each intensity, 1 to 7, in these stages: each bar from its pair of notes, getting busier. The velocity can rise with them. */
function byIntensity(stages: StageRange, vel: number | readonly number[], bars: readonly ((high: string, low: string) => string)[]): PatternRow[] {
    return bars.map((bar, index) => ({ levels: `${index + 1 as Intensity}`, stages, vel: typeof vel === 'number' ? vel : vel[index], grid: figure(bar) }));
}

/**
 * Two notes in turn: quavers a beat and a half apart at intensity 1, half a beat apart at 2, then without a gap,
 * then semiquavers, leaping up an octave and rippling at the top.
 */
const alternating = (turn: boolean) => [
    (h: string, l: string) => (turn ? [l, h] : [h, l]).map(n => `${n}-.. ....`).join(' '),
    (h: string, l: string) => (turn ? [l, h, l, h] : [h, l, h, l]).map(n => `${n}-..`).join(' '),
    (h: string, l: string) => Array(4).fill(turn ? `${l}-${h}-` : `${h}-${l}-`).join(' '),
    (h: string, l: string) => Array(4).fill(turn ? `${l}${h}${l}${h}` : `${h}${l}${h}${l}`).join(' '),
    (h: string, l: string) => Array(4).fill(turn ? `${l}${h}${l}${up(h)}` : `${h}${l}${up(h)}${l}`).join(' '),
    (h: string, l: string) => turn
        ? `${l}${h}${l}${up(h)} ${l}${h}${l}${up(h)} ${l}${h}${up(l)}${up(h)} ${up(l)}${up(h)}${up(l)}${h}`
        : `${h}${l}${up(h)}${l} ${h}${l}${up(h)}${l} ${h}${l}${up(h)}${up(l)} ${up(h)}${up(l)}${up(h)}${l}`,
    (h: string, l: string) => `${l}${h}${up(l)}${up(h)} ${l}${h}${up(l)}${up(h)} ${l}${h}${up(l)}${up(h)} ${up(h)}${up(l)}${h}${l}`,
];

/** The trumpet's call on the figure's notes: one held note at first, then a dotted rhythm, quickening at the top. */
const call = [
    (h: string) => `${h}--- ---- ---- ----`,
    (h: string, l: string) => `${h}--- ---- ${l}--- ----`,
    (h: string, l: string) => `${h}--- --${l}- ${h}--- ----`,
    (h: string, l: string) => `${h}--- --${l}- ${h}-${l}- ${h}---`,
    (h: string, l: string) => `${h}--- .${l}${h}- ${l}-${h}- ${l}---`,
    (h: string, l: string) => `${h}-${h}${l} ${h}--- ${l}-${h}${l} ${h}---`,
    (h: string, l: string) => `${h}${l}${h}${l} ${h}--- ${up(h)}-${h}${l} ${h}---`,
];

export const sunward = defineSong({
    name: 'Sunward',
    tempo: 90,
    key: 'E minor',
    // Cellos, an octave down, playing each melody note as a chord with the two chord notes under it:
    // moving the melody note up or down an octave changes the chord's shape.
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
            // The same, then again an octave up.
            chords: 'Em C G D',
            melody: [
                '| B4--- ---- ---- ---- | C5--- ---- ---- ---- |',
                '| B4--- ---- ---- ---- | A4--- ---- ---- ---- |',
                '| B5--- ---- ---- ---- | C6--- ---- ---- ---- |',
                '| B5--- ---- ---- ---- | A5--- ---- ---- ---- |',
            ],
        },
        {
            // Stage 0's notes, with the C leaping up an octave on its bar's last beat, and the B over G an octave up.
            chords: 'Em C G D',
            melody: [
                '| B4--- ---- ---- ---- | C5--- ---- ---- C6--- |',
                '| B5--- ---- ---- ---- | A4--- ---- ---- ---- |',
            ],
        },
        {
            // Octaves, and colour on top: the ninths over C and G, and a major seventh, moving on the last beat of some bars, never the first of each round of the chords.
            chords: 'Em C G D',
            melody: [
                '| B4--- ---- ---- ---- | C5--- ---- ---- D6--- |',
                '| B5--- ---- ---- A5--- | A5--- ---- ---- ---- |',
                '| B5--- ---- ---- ---- | C6--- ---- ---- B5--- |',
                '| B4--- ---- ---- D5--- | A5--- ---- ---- ---- |',
            ],
        },
        {
            // Higher, moving on the last beat of every bar but the first of each round: to colour (the ninths, a major seventh), or a leap of an octave or two.
            chords: 'Em C G D',
            melody: [
                '| B5--- ---- ---- ---- | C6--- ---- ---- D6--- |',
                '| B6--- ---- ---- B4--- | A5--- ---- ---- F#5--- |',
                '| E6--- ---- ---- ---- | G5--- ---- ---- B5--- |',
                '| D6--- ---- ---- B5--- | F#5--- ---- ---- E6--- |',
            ],
        },
    ],

    // Stage 0's notes an octave up, through the progression once more, coming home to E minor.
    outro: {
        chords: 'Em C G D Em',
        melody: [
            '| B5--- ---- ---- ---- | C6--- ---- ---- ---- |',
            '| B5--- ---- ---- ---- | A5--- ---- ---- ---- |',
            '| E5--- ---- ---- ----',
        ],
    },

    // Added to the band's own patterns. At the same intensity, each stage hands the rhythm to another section and adds to the excitement:
    // 0, the harp's figure under held strings; 1, the harp's own patterns (with a pulse from intensity 3) over the bass's 3+3+2; 2, the violins take the figure, over the reactor's stabs and a kick;
    // 3, the harp turns the figure around under the trumpet's call on it, over a backbeat; 4, stage 2 again, with the trumpet's call and a fill into every fourth bar.
    replaceRows: { helm: ['0', '3'], science: ['2', '4'], tactical: '3+' },
    rows: {
        helm: [
            ...byIntensity('0', 0.42, alternating(false)),
            // The harp's pulse waits for intensity 3, so at low intensity it plays as few notes as the figure does.
            { levels: '3+', stages: '1', vel: 0.42, grid: '| 1.1. 1.1. 1.1. 1.1. |' },
            { levels: '3+', stages: '2', vel: 0.32, grid: '| 1.1. 1.1. 1.1. 1.1. |' },
            ...byIntensity('3', 0.42, alternating(true)),
            { levels: '3+', stages: '4', vel: 0.36, grid: '| 1.1. 1.1. 1.1. 1.1. |' },
        ],
        science: [
            { levels: '1+', stages: '0-1', vel: 0.4, grid: '| 5--- ---- ---- ---- | 3--- ---- ---- ---- |' },
            ...byIntensity('2', 0.4, alternating(false)),
            { levels: '1+', stages: '3', vel: 0.42, octave: 1, grid: '| 1--- ---- ---- ---- | 3--- ---- 5--- ---- |' },
            ...byIntensity('4', 0.42, alternating(false)),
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
        tactical: byIntensity('3+', [0.4, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75], call),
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
