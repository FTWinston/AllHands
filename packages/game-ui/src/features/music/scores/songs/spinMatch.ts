import { defineSong, type PatternRow, type StageRange } from '../../types/Score';
import { orchestraBand } from '../bands/orchestraBand';
import { organ } from '../instruments/instruments';

/**
 * Tense and epic, in A minor, for a desperate manoeuvre: matching a tumbling ship's spin to dock with it.
 * In the manner of a big film score's set piece, with music all its own: a relentless string pulse on one note, E,
 * under an organ chorale whose motif grows from stage to stage, from long falling notes to climbing crotchets, while the harmony shifts beneath the pulse.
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

/** A line of the chorale, a bar at a time: `crotchets` and `semibreve` write each bar. */
const line = (...bars: string[]) => `| ${bars.join(' | ')} |`;

/** A bar of four crotchets, e.g. `'E5 D5 E5 C5'`, each let go a 16th early, so they're detached rather than running together. */
const crotchets = (notes: string) => notes.split(' ').map(note => `${note}--.`).join(' ');

const semibreve = (note: string) => `${note}--- ---- ---- ----`;

/**
 * Two bars where the chorale drops out, but for three short stabs: the first bar's downbeat, the second's,
 * and a pickup on the last half-beat, back into the line.
 */
const stabs = (first: string, second: string, pickup: string) => [`${first}-.. .... .... ....`, `${second}-.. .... .... ..${pickup}-`];

/** A melody's lines as one grid, for a row that plays along with it: written the same way, and as long, so it keeps in step. */
const together = (lines: readonly string[]) => lines.reduce((grid, next) => `${grid.slice(0, -1)}${next}`);

/** Stage 3's chorale: a new figure climbing a step a bar, then, after the stabs, again a third higher, falling through the E chord to its G#, which leads back to A. */
const climbing = [
    line(crotchets('A4 B4 C5 A4'), crotchets('B4 C5 D5 B4'), crotchets('C5 D5 E5 C5'), crotchets('B4 C5 B4 G#4')),
    line(...stabs('C5', 'D5', 'D5'), crotchets('E5 F5 G5 E5'), crotchets('E5 D5 B4 G#4')),
];

/** Stage 4's: at the top, the F over E darkening it, a long B, then the stabs, and up to C before coming down. */
const summit = [
    line(crotchets('F5 E5 D5 F5'), crotchets('G#5 F5 E5 G#5'), crotchets('A5 G5 F5 A5'), semibreve('B5')),
    line(...stabs('F5', 'G#5', 'G#5'), crotchets('A5 B5 C6 A5'), crotchets('B5 A5 G#5 E5')),
];

const stageChords = ['Am Am F F', 'Am F Dm E', 'Am F Dm E', 'F G Am E', 'Dm E F E'];

export const spinMatch = defineSong({
    name: 'Spin Match',
    tempo: 126,
    key: 'A minor',
    // A pipe organ, an octave down, playing each note as a chord with the two chord notes under it,
    // with the tune's own note played harder, so it's louder and brighter than the chord, and stands out.
    melodyPart: { instrument: organ, octave: -1, chordNotes: 2, lead: 6, volume: 0.65 },

    // The chorale's motif, a note turning down to its neighbour and back before falling, a step lower each bar, grows from stage to stage:
    // a slow fall in stage 0, then in crotchets, for longer and longer before each long note, then climbing.
    stages: [
        {
            // The motif's fall, slowly: a note a bar, the B over F a sharpened fourth.
            chords: stageChords[0],
            melody: [line(semibreve('E5'), semibreve('D5'), semibreve('C5'), semibreve('B4'))],
            // Held for a bar each, these ring out louder than the crotchets that follow: turned down, so the chorale grows from here.
            melodyTrim: -2.5,
        },
        {
            // The motif in crotchets, falling the same way a bar at a time, then settling on B over E.
            chords: stageChords[1],
            melody: [line(crotchets('E5 D5 E5 C5'), crotchets('D5 C5 D5 A4'), crotchets('C5 B4 C5 A4'), semibreve('B4'))],
        },
        {
            // Stage 1's fall without the rest, outlining E, then answered by the motif turned upside down, rising, before falling to B.
            chords: stageChords[2],
            melody: [
                line(crotchets('E5 D5 E5 C5'), crotchets('D5 C5 D5 A4'), crotchets('C5 B4 C5 A4'), crotchets('B4 E5 D5 B4')),
                line(crotchets('C5 D5 C5 E5'), crotchets('D5 E5 D5 F5'), crotchets('F5 E5 D5 C5'), semibreve('B4')),
            ],
        },
        {
            // Crotchets over F G Am E, with stabs in place of the second round's first two bars. The violins play along once they're intense.
            chords: stageChords[3],
            melody: climbing,
        },
        {
            // Swaying between Dm, E and F without coming home, with stabs again. The violins and trumpet play along once they're intense.
            chords: stageChords[4],
            melody: summit,
        },
    ],

    // Docked: the motif once more, home to A minor at last.
    outro: {
        chords: 'F E Am',
        melody: [line(crotchets('D5 C5 D5 A4'), crotchets('B4 C5 B4 G#4'), semibreve('A4'))],
    },

    // The band's layers, with trims that even them out for this song's patterns, key and tempo, at every stage (from the Balance check story).
    // The band's timpani ring louder in A than in the other songs' keys: turned down to sit as far back as they do there.
    layers: {
        reactor: { ...orchestraBand.layers.reactor, volume: 1.6, trim: [-1, 0.5, -0.5, 0, -1.5, -1.5, -3] },
        helm: { ...orchestraBand.layers.helm, trim: [1, -0.5, -1.5, -2, -0.5, 1, 2.5] },
        engineer: { ...orchestraBand.layers.engineer, trim: [-5, -3, 0, 3, 2, 1.5, 2.5] },
    },

    // The harp and violins play only this song's patterns, in every stage, and the trumpet in the last (all keeping the band's end rows).
    replaceRows: { helm: '0+', science: '0+', tactical: '4' },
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
            // Playing along with the chorale, an octave above the organ, once they're intense in the last two stages.
            { levels: '5+', stages: '3', vel: 0.4, grid: together(climbing) },
            { levels: '5+', stages: '4', vel: 0.4, grid: together(summit) },
        ],
        // The trumpet's own calls, until it's intense in the last stage: then it plays along with the chorale instead, as loud as its calls would have been.
        tactical: [
            ...orchestraBand.layers.tactical.rows.filter(row => ['1', '2', '3', '4'].includes(row.levels)).map(row => ({ ...row, stages: '4' as const })),
            { levels: '5-6', stages: '4', vel: 0.8, grid: together(summit) },
            { levels: '7', stages: '4', vel: 1.1, grid: together(summit) },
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
