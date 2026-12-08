import { describe, expect, it } from 'vitest';
import { getBands, getSongs } from '../musicRegistry';
import { registerGameMusic } from '../scores/music';
import { defineInstrument } from '../types/Instrument';
import { defineBand, defineSong, layerIds, type Band, type LayerScore, type Song } from '../types/Score';
import { validateScore } from './validateScore';

registerGameMusic();

const load = () => Promise.resolve('');
const notes = defineInstrument({ name: 'Notes', samples: { C4: load } });
const kit = defineInstrument({ name: 'Kit', drums: { kick: load, snare: load } });

const layer = (overrides: Partial<LayerScore> = {}): LayerScore => ({
    voice: 'sampled',
    instrument: notes,
    rows: [{ levels: '1+', grid: '| 1--- .... 5--- .... |' }],
    damage: [],
    ...overrides,
});

const testBand = (overrides: Partial<Band['layers']> = {}) => defineBand({
    name: 'Test band',
    buildUp: { build: 4, calm: 3, leaders: 2, background: 2, heat: { card: 0.15, hit: 0.3, shots: 0.35, fade: 15 } },
    layers: {
        ...Object.fromEntries(layerIds.map(id => [id, layer()])) as Band['layers'],
        ...overrides,
    },
});

const testSong = (overrides: Partial<Omit<Song, 'kind'>> = {}) => defineSong({
    name: 'Test song',
    tempo: 100,
    key: 'D minor',
    melodyPart: { instrument: notes },
    stages: [{ chords: 'Dm Bb F C', melody: ['| A4--- --G4- F4--- ---- |'] }],
    outro: { chords: 'Bb C D' },
    ...overrides,
});

describe('validateScore', () => {
    const bands = getBands();
    const songs = getSongs();

    it('has music registered', () => {
        expect(bands.length).toBeGreaterThan(0);
        expect(songs.length).toBeGreaterThan(0);
    });

    describe.each(bands)('band %s', (_bandId, band) => {
        it.each(songs)('validates with song %s', (_songId, song) => {
            const result = validateScore(band, song);
            expect(result.errors).toEqual([]);
            expect(result.score?.layers.map(layer => layer.id)).toEqual(layerIds);
        });
    });

    it('turns grids into events, holding notes over each -', () => {
        const { score } = validateScore(testBand({ helm: layer({ rows: [{ levels: '3-4', vel: 0.45, grid: '| 1-3- 5-8- ..3- 5--- |' }] }) }), testSong());
        const row = score!.layers.find(layer => layer.id === 'helm')!.rows[0];
        expect(row).toMatchObject({ min: 3, max: 4, end: false, velocity: 0.45, length: 16 });
        expect(row.events).toEqual([
            { step: 0, symbol: '1', length: 2 },
            { step: 2, symbol: '3', length: 2 },
            { step: 4, symbol: '5', length: 2 },
            { step: 6, symbol: '8', length: 2 },
            { step: 10, symbol: '3', length: 2 },
            { step: 12, symbol: '5', length: 4 },
        ]);
    });

    it('reads intensities, chords and damage beats', () => {
        const { score } = validateScore(testBand({
            reactor: layer({
                rows: [{ levels: '5+', chord: '1357', grid: '| x--- ---- ---- ---- |' }, { levels: 'end', chord: '135', grid: '| x--- ---- ---- ---- |' }],
                damage: [{ above: 35, beat: '2+', change: 'cut' }, { above: 80, beat: '4a', change: 'shift', semitones: -1, only: 5 }],
            }),
        }), testSong());
        const reactor = score!.layers[0];
        expect(reactor.rows[0]).toMatchObject({ min: 5, max: 7, chord: [1, 3, 5, 7] });
        expect(reactor.rows[1]).toMatchObject({ end: true, chord: [1, 3, 5] });
        expect(reactor.damage.map(rule => rule.step)).toEqual([6, 15]);
    });

    it('plays chords only in rows that give one', () => {
        const { score, errors } = validateScore(testBand({
            science: layer({
                rows: [{ levels: '1+', chord: '158', grid: '| x--- ---- ---- ---- |' }, { levels: '2+', grid: '| 5--- ---- 3--- ---- |' }],
            }),
        }), testSong());
        expect(errors).toEqual([]);
        const science = score!.layers.find(layer => layer.id === 'science')!;
        expect(science.rows.map(row => row.chord)).toEqual([[1, 5, 8], null]);
    });

    it('needs a sampled layer\'s instrument, with recordings named for their notes', () => {
        const { errors } = validateScore(testBand({
            helm: layer({ instrument: undefined }),
            science: layer({ instrument: defineInstrument({ name: 'Test', samples: { C4: load, middle: load } }) }),
            engineer: layer({ voice: 'drums', instrument: undefined, rows: [] }),
            hull: layer({ voice: 'drums', instrument: kit, rows: [{ levels: '1+', drum: 'crash', grid: '| x... .... .... .... |' }] }),
        }), testSong());
        expect(errors).toEqual([
            'Band "Test band", layer helm: name the instrument that plays its samples',
            'Band "Test band", layer science: the instrument\'s recordings need to be named for their notes, like C3 or F#4, not middle',
            'Band "Test band", layer engineer: name the instrument whose drums it plays',
            'Band "Test band", layer hull, row 1: the instrument has no recording of the crash',
        ]);
    });

    it('gives chords the key\'s third, unless their name says otherwise', () => {
        const { score } = validateScore(testBand(), testSong({ stages: [{ chords: 'Dm D Bb Bbm' }] }));
        expect(score!.stages[0].chords).toEqual([
            { name: 'Dm', degree: 0, thirdShift: 0 },
            { name: 'D', degree: 0, thirdShift: 1 },
            { name: 'Bb', degree: 5, thirdShift: 0 },
            { name: 'Bbm', degree: 5, thirdShift: -1 },
        ]);
    });

    it('needs an instrument for a melody', () => {
        expect(validateScore(testBand(), testSong({ melodyPart: undefined })).errors).toEqual(['Song "Test song", melody part: name the instrument that plays the melody']);
        expect(validateScore(testBand(), testSong({ melodyPart: undefined, stages: [{ chords: 'Dm' }] })).errors).toEqual([]);
        expect(validateScore(testBand(), testSong({ melodyPart: { instrument: notes, chordNotes: 5 } })).errors).toEqual(['Song "Test song", melody part: chordNotes needs to be a whole number from 0 to 3']);
    });

    it('reads melodies as MIDI notes, over every line', () => {
        const { score } = validateScore(testBand(), testSong({
            stages: [{ chords: 'Dm', melody: ['| A4--- --G4- F4--- ---- |', '| D5--- .... .... .... |'] }],
        }));
        expect(score!.stages[0].melodyLength).toBe(32);
        expect(score!.stages[0].melody).toEqual([
            { step: 0, pitch: 69, length: 6 },
            { step: 6, pitch: 67, length: 2 },
            { step: 8, pitch: 65, length: 8 },
            { step: 16, pitch: 74, length: 4 },
        ]);
    });

    it('lets a song change the build-up, and replace layers', () => {
        const drums = layer({ voice: 'drums', instrument: kit, rows: [{ levels: '1+', drum: 'kick', grid: '| X... .... .... .... |' }] });
        const { score } = validateScore(testBand(), testSong({ buildUp: { build: 6, heat: { fade: 20 } }, layers: { hull: drums } }));
        expect(score!.buildUp).toMatchObject({ build: 6, calm: 3, heat: { card: 0.15, fade: 20 } });
        expect(score!.layers[5].voice).toBe('drums');
    });

    it('reads which stages a row plays in, and adds a song\'s rows to the band\'s layers', () => {
        const { score } = validateScore(
            testBand({ helm: layer({ rows: [{ levels: '1+', stages: '1-2', grid: '| 1--- .... 5--- .... |' }] }) }),
            testSong({
                stages: [{ chords: 'Dm' }, { chords: 'Bb' }, { chords: 'F' }],
                rows: { helm: [{ levels: '3+', stages: '2+', grid: '| 1.1. 1.1. 1.1. 1.1. |' }] },
            })
        );
        const rows = score!.layers.find(layer => layer.id === 'helm')!.rows;
        expect(rows).toMatchObject([{ firstStage: 1, lastStage: 2 }, { min: 3, firstStage: 2, lastStage: Infinity }]);
        expect(score!.layers.find(layer => layer.id === 'science')!.rows).toMatchObject([{ firstStage: 0, lastStage: Infinity }]);
    });

    it('leaves out the band\'s rows in the stages where a song replaces them, but keeps their end rows', () => {
        const { score } = validateScore(
            testBand({ helm: layer({ rows: [
                { levels: '1+', grid: '| 1--- .... 5--- .... |' },
                { levels: '1+', stages: '1', grid: '| 5--- .... .... .... |' },
                { levels: 'end', grid: '| 1--- ---- ---- ---- |' },
            ] }) }),
            testSong({
                stages: [{ chords: 'Dm' }, { chords: 'Bb' }, { chords: 'F' }],
                rows: { helm: [{ levels: '1+', stages: '1', grid: '| B4-G4- B4-G4- B4-G4- F#4-G4- |' }] },
                replaceRows: { helm: '1' },
            })
        );
        const rows = score!.layers.find(layer => layer.id === 'helm')!.rows;
        expect(rows).toMatchObject([
            { firstStage: 0, lastStage: 0 },
            { firstStage: 2, lastStage: Infinity },
            { end: true },
            { firstStage: 1, lastStage: 1 },
        ]);
        expect(rows[3].events.map(event => event.symbol)).toEqual(['B4', 'G4', 'B4', 'G4', 'B4', 'G4', 'F#4', 'G4']);
    });

    it('reports replaced stages it can\'t read, or that start after the last stage', () => {
        const result = validateScore(testBand(), testSong({ replaceRows: { helm: '2-1', science: '3' } }));
        expect(result.errors).toEqual([
            'Song "Test song", replaceRows for layer helm: can\'t read the stages "2-1": write them like "2", "1-3" or "2+", counting from 0',
            'Song "Test song", replaceRows for layer science: stages "3" start after the last stage, 0',
        ]);
    });

    it('replaces a layer\'s rows in more than one range of stages', () => {
        const { score } = validateScore(
            testBand(),
            testSong({ stages: [{ chords: 'Dm' }, { chords: 'Bb' }, { chords: 'F' }, { chords: 'C' }], replaceRows: { helm: ['1', '3+'] } })
        );
        expect(score!.layers.find(layer => layer.id === 'helm')!.rows).toMatchObject([{ firstStage: 0, lastStage: 0 }, { firstStage: 2, lastStage: 2 }]);
    });

    it('reports rows a song adds that its band\'s sound can\'t play', () => {
        const result = validateScore(testBand(), testSong({ rows: { hull: [{ levels: '1', stages: '3-1', grid: '| 1--- .... .... .... |' }] } }));
        expect(result.errors).toEqual(['Song "Test song", row 1 added to Test band\'s hull (sampled): can\'t read the stages "3-1": write them like "2", "1-3" or "2+", counting from 0']);
    });

    describe('reports errors that name the layer and row', () => {
        it.each([
            ['a bar that is too short', layer({ rows: [{ levels: '1', grid: '| 1--- .... 5--- ... |' }] }), 'Band "Test band", layer helm, row 1: bar 1 has 15 steps; it needs 16'],
            ['the wrong second bar', layer({ rows: [{ levels: '1', grid: '| 1--- .... 5--- .... | 5--- |' }] }), 'Band "Test band", layer helm, row 1: bar 2 has 4 steps; it needs 16'],
            ['a symbol it cannot read', layer({ rows: [{ levels: '1', grid: '| 1--- .... ?--- .... |' }] }), 'Band "Test band", layer helm, row 1: can\'t read "1---....?---...."'],
            ['a drum hit on a sampled layer', layer({ rows: [{ levels: '1', grid: '| 1--- .... x--- .... |' }] }), 'Band "Test band", layer helm, row 1: use digits 1-9, note names like B4, or M for notes, not "x"'],
            ['a backwards range', layer({ rows: [{ levels: '4-2', grid: '| 1--- .... 5--- .... |' }] }), 'Band "Test band", layer helm, row 1: can\'t read the intensities "4-2"'],
            ['a damage rule over 100%', layer({ damage: [{ above: 120, beat: '1', change: 'drop' }] }), 'Band "Test band", layer helm, damage rule 1: above needs to be a percentage from 0 to 99'],
            ['a drum row without a drum', layer({ voice: 'drums', instrument: kit, rows: [{ levels: '1', grid: '| x... .... .... .... |' }] }), 'Band "Test band", layer helm, row 1: name the drum: kick, snare, hat, open, tom, crash'],
        ])('%s', (_name, helm, error) => {
            expect(validateScore(testBand({ helm }), testSong())).toEqual({ score: null, errors: [error] });
        });

        it('names the song for a layer it replaces', () => {
            const result = validateScore(testBand(), testSong({ layers: { hull: layer({ rows: [{ levels: '1', grid: '| 1 |' }] }) } }));
            expect(result.errors).toEqual(['Song "Test song", layer hull, row 1: bar 1 has 1 steps; it needs 16']);
        });

        it('names the stage for chords out of the key', () => {
            const result = validateScore(testBand(), testSong({ stages: [{ chords: 'Dm', melody: ['| A4-- |'] }, { chords: 'Dm C#' }] }));
            expect(result.errors).toEqual([
                'Song "Test song", stage 0, melody line 1: bar 1 has 3 steps; it needs 16',
                'Song "Test song", stage 1: chord "C#" doesn\'t start on a note of the key',
            ]);
        });

        it('reports a melody that uses chord notes', () => {
            const result = validateScore(testBand(), testSong({ outro: { chords: 'Dm', melody: ['| 1--- .... .... .... |'] } }));
            expect(result.errors).toEqual(['Song "Test song", outro, melody line 1: "1" isn\'t a note: melodies use note names like A4 or Bb3']);
        });

        it('reports settings out of range', () => {
            const result = validateScore(testBand(), testSong({ tempo: 300, buildUp: { calm: 9 } }));
            expect(result.errors).toEqual([
                'Song "Test song": the tempo needs to be from 40 to 240',
                'Song "Test song": calm needs to be a whole number from 1 to 7',
            ]);
        });
    });
});
