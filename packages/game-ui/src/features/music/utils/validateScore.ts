import { drumSounds, layerIds, voiceTypes, type Band, type BuildUp, type DrumSound, type LayerId, type LayerScore, type PatternRow, type Section, type Song, type VoiceType } from '../types/Score';
import { noteNameToMidi, pitchClassOf, scales } from './theory';
import type { Chord, GridEvent, Key, Score, ValidDamageRule, ValidLayer, ValidMelodyPart, ValidRow, ValidSection } from '../types/ValidScore';

export type ScoreValidation
    = | { readonly score: Score; readonly errors: readonly [] }
        | { readonly score: null; readonly errors: readonly string[] };

const stepsPerBar = 16;
const gridToken = /[A-G][#b]?\d|[1-9]|[.\-xXoM]/g;
const beatSuffixes = ['', 'e', '+', 'a'];

const buildUpLimits: Record<Exclude<keyof BuildUp, 'heat'>, [number, number]> = {
    build: [1, 32],
    calm: [1, 7],
    leaders: [0, 9],
    background: [0, 7],
};

/**
 * Put a band and a song together, and check them: the grids, chords, melodies and damage rules, and that every number is in range.
 * The song's build-up changes and layers replace the band's. Each error names the score and the part of it that's wrong.
 */
export function validateScore(band: Band, song: Song): ScoreValidation {
    const errors: string[] = [];
    const bandLabel = `Band "${band.name}"`;
    const songLabel = `Song "${song.name}"`;

    if (!(song.tempo >= 40 && song.tempo <= 240)) {
        errors.push(`${songLabel}: the tempo needs to be from 40 to 240`);
    }

    const buildUp = validateBuildUp(band.buildUp, song.buildUp, error => errors.push(error), bandLabel, songLabel);
    if (band.dynamics !== undefined && !(band.dynamics >= 0 && band.dynamics <= 20)) {
        errors.push(`${bandLabel}: dynamics needs to be from 0 to 20 dB`);
    }
    const key = parseKey(song.key);
    if (!key) {
        errors.push(`${songLabel}: write the key like "D minor"`);
    }
    const sectionKey = key ?? { tonic: 0, scale: scales.major };

    if (!song.stages.length) {
        errors.push(`${songLabel}: add at least one stage`);
    }
    const stages = song.stages.map((stage, index) => validateSection(stage, sectionKey, error => errors.push(`${songLabel}, stage ${index}${error}`)));
    const outro = validateSection(song.outro, sectionKey, error => errors.push(`${songLabel}, outro${error}`));

    const layers = layerIds.map((id) => {
        const replaced = song.layers?.[id];
        const label = replaced ? songLabel : bandLabel;
        const layer = replaced ?? band.layers[id];
        const valid = validateLayer(id, layer, error => errors.push(`${label}, layer ${id}${error}`));
        const added = (song.rows?.[id] ?? [])
            .map((row, index) => validateRow(layer, row, error => errors.push(`${songLabel}, row ${index + 1} added to ${band.name}'s ${id} (${layer.voice})${error.startsWith(':') ? '' : ': '}${error}`)))
            .filter(row => row !== null);
        if (added.some(row => row.firstStage >= song.stages.length)) {
            errors.push(`${songLabel}, rows added to layer ${id}: a row's stages start after the last stage, ${song.stages.length - 1}`);
        }

        const replacing = song.replaceRows?.[id];
        let rows = valid.rows;
        for (const range of replacing === undefined ? [] : typeof replacing === 'string' ? [replacing] : replacing) {
            const replaced = parseStages(range);
            if (!replaced) {
                errors.push(`${songLabel}, replaceRows for layer ${id}: can't read the stages "${range}": write them like "2", "1-3" or "2+", counting from 0`);
            } else if (replaced.firstStage >= song.stages.length) {
                errors.push(`${songLabel}, replaceRows for layer ${id}: stages "${range}" start after the last stage, ${song.stages.length - 1}`);
            } else {
                rows = rows.flatMap(row => withoutStages(row, replaced));
            }
        }
        return added.length || rows !== valid.rows ? { ...valid, rows: [...rows, ...added] } : valid;
    });

    const melody = validateMelodyPart(song, [...stages, outro].some(section => section.melody.length > 0), error => errors.push(`${songLabel}, melody part${error}`));

    if (errors.length) {
        return { score: null, errors };
    }

    return {
        score: {
            bandName: band.name,
            songName: song.name,
            tempo: song.tempo,
            key: key!,
            buildUp,
            dynamics: band.dynamics ?? 7,
            stages,
            outro,
            melody,
            layers,
        },
        errors: [],
    };
}

function validateBuildUp(bandBuildUp: BuildUp, songBuildUp: Song['buildUp'], report: (error: string) => void, bandLabel: string, songLabel: string): BuildUp {
    const buildUp: BuildUp = { ...bandBuildUp, ...songBuildUp, heat: { ...bandBuildUp.heat, ...songBuildUp?.heat } };

    for (const [setting, [min, max]] of Object.entries(buildUpLimits)) {
        const value = buildUp[setting as keyof typeof buildUpLimits];
        if (!Number.isInteger(value) || value < min || value > max) {
            const label = songBuildUp && setting in songBuildUp ? songLabel : bandLabel;
            report(`${label}: ${setting} needs to be a whole number from ${min} to ${max}`);
        }
    }

    for (const [kind, value] of Object.entries(buildUp.heat)) {
        if (!(value >= 0) || (kind === 'fade' && value < 1)) {
            const label = songBuildUp?.heat && kind in songBuildUp.heat ? songLabel : bandLabel;
            report(`${label}: heat ${kind} needs to be ${kind === 'fade' ? 'at least 1 second' : 'zero or more'}`);
        }
    }

    return buildUp;
}

function parseKey(text: string): Key | null {
    const [tonicName, mode] = text.split(' ');
    const tonic = pitchClassOf(tonicName ?? '');
    if (tonic === null || !/^[A-G][#b]?$/.test(tonicName) || (mode !== 'major' && mode !== 'minor')) {
        return null;
    }
    return { tonic, scale: scales[mode] };
}

/** Split a grid into its steps, checking each bar has 16. */
function parseGrid(grid: string, report: (error: string) => void) {
    const bars = grid.split('|').map(bar => bar.replace(/\s+/g, '')).filter(Boolean);
    if (!bars.length) {
        report('the grid is empty');
        return null;
    }

    const steps: string[] = [];
    for (let i = 0; i < bars.length; i++) {
        const tokens = bars[i].match(gridToken) ?? [];
        if (tokens.join('') !== bars[i]) {
            report(`can't read "${bars[i]}"`);
            return null;
        }
        if (tokens.length !== stepsPerBar) {
            report(`bar ${i + 1} has ${tokens.length} steps; it needs ${stepsPerBar}`);
            return null;
        }
        steps.push(...tokens);
    }
    return steps;
}

/** Turn steps into events: each symbol starts one, and each `-` after it holds it a step longer. */
function toEvents(steps: readonly string[]): GridEvent[] {
    const events: { step: number; symbol: string; length: number }[] = [];
    let lastEnd = -1;
    steps.forEach((symbol, step) => {
        if (symbol === '-') {
            if (events.length && lastEnd === step) {
                events[events.length - 1].length++;
                lastEnd++;
            }
        } else if (symbol !== '.') {
            events.push({ step, symbol, length: 1 });
            lastEnd = step + 1;
        }
    });
    return events;
}

function parseChords(text: string, key: Key, report: (error: string) => void) {
    const names = text.split(/\s+/).filter(Boolean);
    if (!names.length) {
        report('list the chords, one per bar');
    }

    const chords: Chord[] = [];
    for (const name of names) {
        const pitchClass = pitchClassOf(name);
        const degree = pitchClass === null ? -1 : key.scale.findIndex(step => (key.tonic + step) % 12 === pitchClass);
        const quality = name.replace(/^[A-G][#b]?/, '');
        if (degree < 0) {
            report(`chord "${name}" doesn't start on a note of the key`);
            continue;
        }
        if (!/^(m|min|°|dim|maj|)$/.test(quality)) {
            report(`chord "${name}" should be a note name, then "m" if it's minor`);
            continue;
        }
        // The key gives each chord its usual third; "m" (or "°") or a bare letter can change it, e.g. D major in D minor.
        const wantedThird = /^(m|min|°|dim)$/.test(quality) ? 3 : 4;
        const keyThird = (key.scale[(degree + 2) % 7] - key.scale[degree] + 12) % 12;
        chords.push({ name, degree, thirdShift: wantedThird - keyThird });
    }
    return chords;
}

function validateSection(section: Section, key: Key, report: (error: string) => void): ValidSection {
    const chords = parseChords(section.chords, key, error => report(`: ${error}`));

    const steps: string[] = [];
    (section.melody ?? []).forEach((line, index) => {
        const lineReport = (error: string) => report(`, melody line ${index + 1}: ${error}`);
        const lineSteps = parseGrid(line, lineReport);
        if (!lineSteps) {
            return;
        }
        const notANote = lineSteps.find(step => step !== '-' && step !== '.' && noteNameToMidi(step) === null);
        if (notANote) {
            lineReport(`"${notANote}" isn't a note: melodies use note names like A4 or Bb3`);
            return;
        }
        steps.push(...lineSteps);
    });

    return {
        chords,
        melody: toEvents(steps).map(event => ({ step: event.step, pitch: noteNameToMidi(event.symbol)!, length: event.length })),
        melodyLength: steps.length,
    };
}

function validateMelodyPart(song: Song, hasMelody: boolean, report: (error: string) => void): ValidMelodyPart | null {
    const part = song.melodyPart;
    if (!part) {
        if (hasMelody) {
            report(': name the instrument that plays the melody');
        }
        return null;
    }
    if (!Object.keys(part.instrument.samples ?? {}).length) {
        report(': the instrument has no recordings');
    }
    if (part.octave !== undefined && !Number.isInteger(part.octave)) {
        report(': octave needs to be a whole number');
    }
    if (part.chordNotes !== undefined && !(Number.isInteger(part.chordNotes) && part.chordNotes >= 0 && part.chordNotes <= 3)) {
        report(': chordNotes needs to be a whole number from 0 to 3');
    }
    if (part.volume !== undefined && !(part.volume >= 0 && part.volume <= 4)) {
        report(': volume needs to be from 0 to 4');
    }
    return { instrument: part.instrument, octave: part.octave ?? 0, chordNotes: part.chordNotes ?? 0, volume: part.volume ?? 0.6 };
}

function parseIntensities(levels: PatternRow['levels']) {
    if (levels === 'end') {
        return { min: 99, max: 99, end: true };
    }
    const match = /^([1-7])(?:-([1-7])|(\+))?$/.exec(levels);
    if (!match) {
        return null;
    }
    const min = Number(match[1]);
    const max = match[2] ? Number(match[2]) : match[3] ? 7 : min;
    return max < min ? null : { min, max, end: false };
}

function parseStages(stages: PatternRow['stages']) {
    if (stages === undefined) {
        return { firstStage: 0, lastStage: Infinity };
    }
    const match = /^(\d+)(?:-(\d+)|(\+))?$/.exec(stages);
    if (!match) {
        return null;
    }
    const firstStage = Number(match[1]);
    const lastStage = match[2] ? Number(match[2]) : match[3] ? Infinity : firstStage;
    return lastStage < firstStage ? null : { firstStage, lastStage };
}

/** A row's stages, less those in which a song's rows replace its layer's: as many as two rows, or none. Its end rows still play. */
function withoutStages(row: ValidRow, replaced: { firstStage: number; lastStage: number }): ValidRow[] {
    if (row.end) {
        return [row];
    }
    const parts: ValidRow[] = [];
    if (row.firstStage < replaced.firstStage) {
        parts.push({ ...row, lastStage: Math.min(row.lastStage, replaced.firstStage - 1) });
    }
    if (row.lastStage > replaced.lastStage) {
        parts.push({ ...row, firstStage: Math.max(row.firstStage, replaced.lastStage + 1) });
    }
    return parts;
}

const symbolsForRow = (voice: VoiceType, playsChord: boolean) => voice === 'drums' || playsChord
    ? { pattern: /^[.\-xXo]$/, help: 'use o, x or X for hits' }
    : { pattern: /^([.\-1-9M]|[A-G][#b]?\d)$/, help: 'use digits 1-9, note names like B4, or M for notes' };

function validateRow(layer: LayerScore, row: PatternRow, report: (error: string) => void): ValidRow | null {
    const intensities = parseIntensities(row.levels);
    if (!intensities) {
        report(`can't read the intensities "${row.levels}"`);
        return null;
    }
    const stages = parseStages(row.stages);
    if (!stages) {
        report(`can't read the stages "${row.stages}": write them like "2", "1-3" or "2+", counting from 0`);
        return null;
    }

    const voice = layer.voice;
    const playsChord = voice === 'sampled' && row.chord !== undefined;

    if (voice === 'drums' && (!row.drum || !drumSounds.includes(row.drum))) {
        report(`name the drum: ${drumSounds.join(', ')}`);
        return null;
    }
    if (voice !== 'drums' && row.drum) {
        report('only drums play a drum');
        return null;
    }
    if (voice === 'drums' && layer.instrument && !layer.instrument.drums?.[row.drum!]) {
        report(`the instrument has no recording of the ${row.drum}`);
        return null;
    }
    if (row.chord !== undefined && !/^[1-9]+$/.test(row.chord)) {
        report('write the chord as its notes, like "1357"');
        return null;
    }
    if (row.chord !== undefined && !playsChord) {
        report('drums don\'t play chords');
        return null;
    }
    if (row.vel !== undefined && !(row.vel >= 0 && row.vel <= 2)) {
        report('vel needs to be from 0 to 2');
        return null;
    }
    if (row.harmony !== undefined && !Number.isInteger(row.harmony)) {
        report('harmony needs to be a whole number of notes');
        return null;
    }
    if (row.octave !== undefined && !Number.isInteger(row.octave)) {
        report('octave needs to be a whole number');
        return null;
    }

    const steps = parseGrid(row.grid, report);
    if (!steps) {
        return null;
    }

    const allowed = symbolsForRow(voice, playsChord);
    const wrong = steps.find(step => !allowed.pattern.test(step));
    if (wrong) {
        report(`${allowed.help}, not "${wrong}"`);
        return null;
    }

    return {
        ...intensities,
        ...stages,
        velocity: row.vel ?? 0.7,
        octave: row.octave ?? 0,
        harmony: row.harmony ?? 0,
        chord: playsChord ? [...row.chord ?? '135'].map(Number) : null,
        drum: row.drum ?? null,
        length: steps.length,
        events: toEvents(steps),
    };
}

function validateLayer(id: LayerId, layer: LayerScore, report: (error: string) => void): ValidLayer {
    if (!voiceTypes.includes(layer.voice)) {
        report(`: the sound must be one of ${voiceTypes.join(', ')}`);
    }
    if (!layer.instrument) {
        report(layer.voice === 'drums' ? ': name the instrument whose drums it plays' : ': name the instrument that plays its samples');
    }
    const badNotes = [...Object.keys(layer.instrument?.samples ?? {}), ...Object.keys(layer.instrument?.short ?? {})]
        .filter(note => noteNameToMidi(note) === null);
    if (badNotes.length) {
        report(`: the instrument's recordings need to be named for their notes, like C3 or F#4, not ${badNotes.join(', ')}`);
    }
    if (layer.voice === 'sampled' && layer.instrument && !Object.keys(layer.instrument.samples ?? {}).length) {
        report(': the instrument has no recordings');
    }
    const badDrums = Object.keys(layer.instrument?.drums ?? {}).filter(sound => !drumSounds.includes(sound as DrumSound));
    if (badDrums.length) {
        report(`: the instrument's drum recordings need to be named for the drums, ${drumSounds.join(', ')}, not ${badDrums.join(', ')}`);
    }
    if (layer.voice === 'drums' && layer.instrument && !Object.keys(layer.instrument.drums ?? {}).length) {
        report(': the instrument has no drum recordings');
    }

    const ranges: [keyof LayerScore, number, number][] = [['pan', -1, 1], ['reverb', 0, 1], ['echo', 0, 1], ['duck', 0, 1], ['volume', 0, 4]];
    for (const [setting, min, max] of ranges) {
        const value = layer[setting] as number | undefined;
        if (value !== undefined && !(value >= min && value <= max)) {
            report(`: ${setting} needs to be from ${min} to ${max}`);
        }
    }
    if (layer.octave !== undefined && !Number.isInteger(layer.octave)) {
        report(': octave needs to be a whole number');
    }
    if (layer.trim && (layer.trim.length !== 7 || !layer.trim.every(Number.isFinite))) {
        report(': trim needs 7 numbers, the dB for intensity 1 to 7');
    }

    const rows = layer.rows
        .map((row, index) => validateRow(layer, row, error => report(`, row ${index + 1}: ${error}`)))
        .filter(row => row !== null);

    const damage = layer.damage.map((rule, index): ValidDamageRule | null => {
        const ruleReport = (error: string) => report(`, damage rule ${index + 1}: ${error}`);
        const beat = /^([1-4])(e|\+|a)?$/.exec(rule.beat);
        if (!beat) {
            ruleReport(`can't read the beat "${rule.beat}"`);
            return null;
        }
        if (!(rule.above >= 0 && rule.above < 100)) {
            ruleReport('above needs to be a percentage from 0 to 99');
            return null;
        }
        if ((rule.change === 'shift' || rule.change === 'add') && !Number.isInteger(rule.semitones)) {
            ruleReport(`${rule.change} needs a whole number of semitones`);
            return null;
        }
        if (rule.change === 'shift' && rule.only !== undefined && !(Number.isInteger(rule.only) && rule.only >= 1 && rule.only <= 9)) {
            ruleReport('only needs to be a chord note, 1 to 9');
            return null;
        }
        return { ...rule, step: (Number(beat[1]) - 1) * 4 + beatSuffixes.indexOf(beat[2] ?? '') };
    }).filter(rule => rule !== null);

    return {
        id,
        voice: layer.voice,
        instrument: layer.instrument ?? null,
        name: layer.name ?? id[0].toUpperCase() + id.slice(1),
        octave: layer.octave ?? 0,
        pan: layer.pan ?? 0,
        reverb: layer.reverb ?? 0.15,
        echo: layer.echo ?? 0,
        duck: layer.duck ?? 0,
        volume: layer.volume ?? 0.9,
        cards: layer.cards ?? true,
        trim: layer.trim ?? null,
        rows,
        damage,
    };
}
