import { layerIds, type DrumSound, type LayerId } from './types/Score';
import { chordNote, noteNameToMidi, shiftInKey } from './utils/theory';
import type { Chord, GridEvent, Key, Score, ValidDamageRule, ValidLayer, ValidRow, ValidSection } from './types/ValidScore';

/*
 * The conductor decides what the music plays, one 16th-note step at a time, from the score and what's happening in the game.
 * It's pure state: it makes no sound, and knows nothing of time except each step's length (see `MusicPlayer` for that).
 */

export const stepsPerBar = 16;
const stepsPerBeat = 4;

/** Seconds that the temporary damage from a hit takes to fade (to about a third). */
const hitFadeSeconds = 1.4;
/** How much temporary damage a hit does, in percent. */
const hitDamage = 60;
/** How many intensity levels a card boosts its layer by, for a bar. */
const cardBoost = 2;
const maxIntensity = 7;

/** Velocities of drum hits: `o` soft, `x`, `X` accented. */
const drumVelocities: Record<string, number> = { o: 0.35, x: 0.75, X: 1 };

/** A note (or chord, or drum hit) for a voice to play. */
export interface ConductorNote {
    /** In steps from the start of the step. */
    readonly offset: number;
    /** In steps. */
    readonly length: number;
    readonly velocity: number;
    /** MIDI notes. Chords play them all as one; other notes come one at a time. Empty for drums. */
    readonly pitches: readonly number[];
    /** The intensity that colours the voice: higher opens its filter. */
    readonly level: number;
    readonly drum?: DrumSound;
    /** Retunes a drum hit. */
    readonly semitones?: number;
}

/** Silence a layer for part of a step: for a `cut` damage rule, or the stutter after a hit. */
export interface Gate {
    /** In steps from the start of the step. */
    readonly close: number;
    readonly open: number;
}

/** Why a layer plays at a different intensity from its power. */
export type LevelReason = 'card' | 'ceiling' | 'background' | 'outro' | null;

export interface LayerStatus {
    readonly id: LayerId;
    readonly level: number;
    readonly reason: LevelReason;
    /** Its system's damage plus any temporary damage from hits, in percent. */
    readonly damage: number;
    /** Temporary damage from hits, in percent. */
    readonly hitDamage: number;
    /** For each of its damage rules, whether damage has passed it. */
    readonly activeRules: readonly boolean[];
    /** For each of its damage rules, whether it has a note to change at the current intensity (`cut` always does). */
    readonly rulesWithNotes: readonly boolean[];
}

export interface LayerStep extends LayerStatus {
    /** dB to turn the layer up or down by, at its intensity. */
    readonly trim: number;
    readonly gate: Gate | null;
    readonly notes: readonly ConductorNote[];
}

/** How the whole mix should fade at a step. */
export type Fade
    /** Pausing: fade out over a beat. */
    = | 'pause'
    /** Resuming after a pause. */
        | 'resume'
    /** The quiet bar after the outro: fade out over the bar. */
        | 'end';

export interface ConductorStep {
    /** Which step this is, counting from the start, and not counting steps spent paused. */
    readonly position: number;
    /** Seconds this step lasts. */
    readonly duration: number;
    /** Paused: nothing plays, and the position doesn't move on. */
    readonly held: boolean;
    /** The outro has finished: nothing more will play. */
    readonly finished: boolean;
    readonly fade: Fade | null;
    readonly layers: readonly LayerStep[];
    readonly melody: readonly ConductorNote[];
    /** The intensity ceiling, 1 to 7 (7 when the build-up is off). */
    readonly ceiling: number;
    /** Encounter heat, 0 to 1. */
    readonly heat: number;
    /** The progress stage whose chords are playing. */
    readonly stage: number;
    readonly inOutro: boolean;
    /** The chords of the stage (or outro) playing, and which one is playing now. */
    readonly chords: readonly string[];
    readonly chordIndex: number;
    readonly stepInBar: number;
}

export type EncounterOutcome = 'success' | 'failure';

interface LayerState {
    /** 0 to 5 from the game; the mixer goes up to 7. */
    power: number;
    /** 0 to 1. */
    damage: number;
    /** Temporary damage from hits, 0 to 1, which fades. */
    hit: number;
    boostFrom: number;
    boostUntil: number;
    flourishAt: number;
    stutterFrom: number;
    stutterUntil: number;
}

interface Modifiers {
    shifts: { semitones: number; only?: number }[];
    adds: number[];
    stutter: boolean;
    drop: boolean;
    /** Steps late. */
    late: number;
    semitones: number;
}

const noModifiers: Modifiers = { shifts: [], adds: [], stutter: false, drop: false, late: 0, semitones: 0 };

const newLayerState = (): LayerState => ({
    power: 3,
    damage: 0,
    hit: 0,
    boostFrom: -1,
    boostUntil: -1,
    flourishAt: -1,
    stutterFrom: -1,
    stutterUntil: -1,
});

export interface ConductorOptions {
    /** Whether intensity builds up through the encounter, and only the leading layers get busy. Defaults to true; the mixer can turn it off. */
    buildUp?: boolean;
}

export class Conductor {
    private currentScore: Score;
    private pendingScore: Score | null = null;
    private readonly layers = new Map<LayerId, LayerState>(layerIds.map(id => [id, newLayerState()]));

    /** The next step to play. */
    private position = 0;
    /** Where the current song's build-up started: a bar line. */
    private songStart = 0;
    private outroFrom = -1;
    private outcome: EncounterOutcome = 'success';
    private isFinished = false;

    private currentHeat = 0;
    private currentStage = 0;
    private wantedStage = 0;

    private paused = false;
    /** Pausing plays on for a beat as it fades out, then holds. */
    private pauseState: 'playing' | 'fading' | 'held' = 'playing';
    private fadeUntil = -1;

    private readonly buildUpEnabled: boolean;

    constructor(score: Score, options: ConductorOptions = {}) {
        this.currentScore = score;
        this.buildUpEnabled = options.buildUp ?? true;
    }

    get score() {
        return this.currentScore;
    }

    get finished() {
        return this.isFinished;
    }

    get heat() {
        return this.currentHeat;
    }

    /** Seconds per step, at the score's tempo. */
    get stepDuration() {
        return 60 / this.currentScore.tempo / stepsPerBeat;
    }

    /** Swap in a changed score straight away, keeping everything else: for hot reloading the score being played. */
    setScore(score: Score) {
        this.currentScore = score;
        this.pendingScore = null;
        this.currentStage = Math.min(this.currentStage, score.stages.length - 1);
    }

    /** Change to another song (or band) at the next bar line, starting its build-up over. */
    changeSong(score: Score) {
        if (this.position === 0) {
            this.currentScore = score;
        } else {
            this.pendingScore = score;
        }
    }

    /** A layer's system's power: 0 to 5 in the game, though the mixer goes up to 7. */
    setPower(layer: LayerId, power: number) {
        this.layers.get(layer)!.power = Math.max(0, Math.min(maxIntensity, Math.round(power)));
    }

    /** A layer's system's damage, from 0 to 1. */
    setDamage(layer: LayerId, damage: number) {
        this.layers.get(layer)!.damage = Math.max(0, Math.min(1, damage));
    }

    /** The encounter's progress stage. It only changes the chords at a bar line. */
    setStage(stage: number) {
        this.wantedStage = Math.max(0, Math.floor(stage));
    }

    /** Pausing fades out over a beat and holds; resuming starts again from the next bar line. The build-up and heat are frozen meanwhile. */
    setPaused(paused: boolean) {
        this.paused = paused;
    }

    /** A crew system played a card: its layer is boosted by two levels for a bar from the next beat, with a flourish. */
    playCard(layer: LayerId) {
        const state = this.layers.get(layer)!;
        if (!this.layerScore(layer).cards || this.outroFrom >= 0) {
            return false;
        }

        const beat = this.nextBeat();
        state.boostFrom = beat;
        state.boostUntil = beat + stepsPerBar;
        state.flourishAt = beat;
        this.addHeat('card');
        return true;
    }

    /**
     * A system was hit: its layer stutters for a beat from the next one, and takes temporary damage that fades. There's no impact sound.
     * A weaker hit (`strength` under 1) does less temporary damage, and heats the encounter less.
     */
    hit(layer: LayerId, strength = 1) {
        const state = this.layers.get(layer)!;
        state.hit = Math.max(state.hit, strength);
        const beat = this.nextBeat();
        state.stutterFrom = beat;
        state.stutterUntil = beat + stepsPerBeat;
        this.addHeat('hit', strength);
    }

    shotsFired() {
        this.addHeat('shots');
    }

    /** End the encounter: the outro starts at the next bar line. A failure plays it with every layer held back at the background level. */
    end(outcome: EncounterOutcome) {
        if (this.outroFrom >= 0) {
            return;
        }
        this.outroFrom = Math.ceil(this.position / stepsPerBar) * stepsPerBar;
        this.outcome = outcome;
    }

    get ending() {
        return this.outroFrom >= 0;
    }

    /** Work out the next step, and move on to the one after. */
    step(): ConductorStep {
        const duration = this.stepDuration;

        if (this.isFinished) {
            return this.silentStep(duration, { finished: true });
        }

        let fade: Fade | null = null;
        if (this.paused) {
            if (this.pauseState === 'playing') {
                this.pauseState = 'fading';
                this.fadeUntil = this.position + stepsPerBeat;
                fade = 'pause';
            } else if (this.pauseState === 'fading' && this.position >= this.fadeUntil) {
                this.pauseState = 'held';
            }
            if (this.pauseState === 'held') {
                return this.silentStep(duration, { held: true });
            }
        } else if (this.pauseState !== 'playing') {
            if (this.pauseState === 'held') {
                this.position = Math.ceil(this.position / stepsPerBar) * stepsPerBar;
            }
            this.pauseState = 'playing';
            fade = 'resume';
        }

        const position = this.position;

        if (position % stepsPerBar === 0) {
            if (this.pendingScore) {
                this.currentScore = this.pendingScore;
                this.pendingScore = null;
                this.songStart = position;
                this.currentHeat = 0;
            }
            this.currentStage = Math.min(this.wantedStage, this.currentScore.stages.length - 1);
        }

        const result = this.playStep(position, duration, fade);
        this.advance(duration);
        return result;
    }

    private playStep(position: number, duration: number, fade: Fade | null): ConductorStep {
        const score = this.currentScore;
        const stepInBar = position % stepsPerBar;
        let section: ValidSection;
        let chordIndex: number;
        let melodyPosition: number;
        let loopMelody = true;
        let endBar = false;
        const inOutro = this.outroFrom >= 0 && position >= this.outroFrom;

        if (inOutro) {
            const outroStep = position - this.outroFrom;
            const outroBar = Math.floor(outroStep / stepsPerBar);
            const chordCount = score.outro.chords.length;

            if (outroBar > chordCount) {
                this.isFinished = true;
                return this.silentStep(duration, { finished: true, fade });
            }

            // One quiet bar after the last chord: nothing new plays, and the whole mix fades away.
            if (outroBar === chordCount) {
                return {
                    ...this.silentStep(duration, { fade: outroStep % stepsPerBar === 0 ? 'end' : fade }),
                    chords: score.outro.chords.map(chord => chord.name),
                    chordIndex: outroBar,
                };
            }

            section = score.outro;
            chordIndex = outroBar;
            endBar = outroBar === chordCount - 1;
            melodyPosition = outroStep;
            loopMelody = false;
        } else {
            section = score.stages[this.currentStage];
            const songStep = position - this.songStart;
            chordIndex = Math.floor(songStep / stepsPerBar) % section.chords.length;
            melodyPosition = songStep;
        }

        const chord = section.chords[chordIndex];
        const melodyAt = melodyPosition >= 0 && section.melodyLength && (loopMelody || melodyPosition < section.melodyLength)
            ? melodyPosition % section.melodyLength
            : null;
        const melodyNote = melodyAt === null ? null : section.melody.find(note => melodyAt >= note.step && melodyAt < note.step + note.length)?.pitch ?? null;

        const melodyLevel = this.melodyLevel();
        const melody: ConductorNote[] = [];
        if (melodyAt !== null) {
            for (const note of section.melody) {
                if (note.step !== melodyAt) {
                    continue;
                }
                const part = score.melody;
                const pitch = note.pitch + 12 * (part?.octave ?? 0);
                if (part?.chordNotes) {
                    // Played as a chord: the melody note on top, with the chord's nearest notes under it.
                    const below = chordNotesBelow(score.key, chord, pitch, part.chordNotes);
                    if (part.lead) {
                        // The melody's own note harder than the chord's, so the tune stands out.
                        melody.push({ offset: 0, length: note.length, velocity: 0.75 * 10 ** (part.lead / 20), pitches: [pitch], level: melodyLevel });
                        melody.push({ offset: 0, length: note.length, velocity: 0.75, pitches: below, level: melodyLevel });
                    } else {
                        melody.push({ offset: 0, length: note.length, velocity: 0.75, pitches: [pitch, ...below], level: melodyLevel });
                    }
                    continue;
                }
                melody.push({ offset: 0, length: note.length, velocity: 0.75, pitches: [pitch], level: melodyLevel });
                // Busier encounters add a harmony a third below.
                if (melodyLevel >= 5) {
                    melody.push({ offset: 0, length: note.length, velocity: 0.45, pitches: [shiftInKey(score.key, pitch, -2)], level: melodyLevel });
                }
            }
        }

        const statuses = this.layerStatuses(position, inOutro);
        const layers = score.layers.map((layer, index): LayerStep => {
            const status = statuses[index];
            const state = this.layers.get(layer.id)!;
            const level = status.level;
            const trim = level > 0 && layer.trim ? layer.trim[level - 1] : 0;
            const activeRules = endBar ? [] : layer.damage.filter((rule, ruleIndex) => status.activeRules[ruleIndex] && rule.step === stepInBar);

            const stuttering = position >= state.stutterFrom && position < state.stutterUntil;
            const gate = stuttering
                ? { close: 0.5, open: 1 }
                : activeRules.some(rule => rule.change === 'cut') ? { close: 0, open: 0.85 } : null;

            const notes: ConductorNote[] = [];
            const play = (row: ValidRow, event: GridEvent, modifiers: Modifiers) =>
                notes.push(...this.rowNotes(layer, row, event, chord, level, modifiers, melodyNote)
                    .map(note => modifiers.late ? { ...note, offset: note.offset + modifiers.late } : note));

            if (endBar) {
                // End notes hold half a bar longer, so they're still ringing as the quiet bar fades them out.
                for (const row of layer.rows) {
                    if (row.end && playsInStage(row, this.currentStage)) {
                        for (const event of row.events) {
                            if (event.step === stepInBar) {
                                play(row, { ...event, length: event.length + stepsPerBar / 2 }, noModifiers);
                            }
                        }
                    }
                }
                return { ...status, trim, gate, notes };
            }

            if (position === state.flourishAt) {
                notes.push(...this.flourish(layer, chord, level));
            }

            const modifiers = toModifiers(activeRules);
            if (level > 0 && !modifiers.drop) {
                for (const row of layer.rows) {
                    if (level >= row.min && level <= row.max && playsInStage(row, this.currentStage)) {
                        const rowStep = (position - this.songStart) % row.length;
                        for (const event of row.events) {
                            if (event.step === rowStep) {
                                play(row, event, modifiers);
                            }
                        }
                    }
                }
            }

            return { ...status, trim, gate, notes };
        });

        return {
            position,
            duration,
            held: false,
            finished: false,
            fade,
            layers,
            melody,
            ceiling: this.ceiling(position),
            heat: this.currentHeat,
            stage: this.currentStage,
            inOutro,
            chords: section.chords.map(chord => chord.name),
            chordIndex,
            stepInBar,
        };
    }

    /** What each layer plays at a step: its power held under the ceiling, plus any card boost; then only the leaders may go above the background level. */
    private layerStatuses(position: number, inOutro: boolean): LayerStatus[] {
        const score = this.currentScore;
        const { leaders, background } = score.buildUp;
        const ceiling = this.ceiling(position);

        const levels = score.layers.map((layer) => {
            const state = this.layers.get(layer.id)!;
            const boost = position >= state.boostFrom && position < state.boostUntil ? cardBoost : 0;
            return {
                layer,
                state,
                boost,
                level: Math.min(maxIntensity, Math.min(state.power, ceiling) + boost),
                capped: state.power > ceiling,
            };
        });

        // Ties go to crew layers, which play cards, over the reactor and hull; tied crew layers take turns, changing every `build` bars.
        const crew = levels.filter(entry => entry.layer.cards).map(entry => entry.layer.id);
        const turn = Math.floor(position / (stepsPerBar * score.buildUp.build)) * leaders;
        const order = (id: LayerId) => {
            const index = crew.indexOf(id);
            return index < 0 ? crew.length : (index - turn % crew.length + crew.length) % crew.length;
        };
        const leading = new Set([...levels]
            .sort((a, b) => (b.level - a.level) || (b.state.power - a.state.power) || (order(a.layer.id) - order(b.layer.id)))
            .slice(0, leaders)
            .map(entry => entry.layer.id));

        return levels.map(({ layer, state, boost, level, capped }): LayerStatus => {
            let reason: LevelReason = boost ? 'card' : capped && this.buildUpEnabled ? 'ceiling' : null;
            if (this.buildUpEnabled && !boost && !leading.has(layer.id) && level > background) {
                level = background;
                reason = 'background';
            }
            // A failed encounter's outro sounds deflated: nothing gets above the background level.
            if (inOutro && this.outcome === 'failure' && level > background) {
                level = background;
                reason = 'outro';
            }

            const damage = Math.min(100, state.damage * 100 + state.hit * hitDamage);
            return {
                id: layer.id,
                level,
                reason,
                damage,
                hitDamage: state.hit * hitDamage,
                activeRules: layer.damage.map(rule => rule.above < damage),
                rulesWithNotes: layer.damage.map(rule => rule.change === 'cut' || hasNoteAt(layer, rule, level, this.currentStage)),
            };
        });
    }

    /** The intensity ceiling: it starts at 1 and rises a level every few bars, up to the calm limit. Heat can push it higher. */
    private ceiling(position: number) {
        if (!this.buildUpEnabled) {
            return maxIntensity;
        }
        const { build, calm } = this.currentScore.buildUp;
        const built = Math.min(1 + Math.floor(Math.max(0, position - this.songStart) / stepsPerBar / build), calm);
        return Math.min(maxIntensity, Math.max(built, 1 + Math.round(this.currentHeat * 5)));
    }

    /** The melody gets brighter, and gains a harmony, as the encounter progresses. */
    private melodyLevel() {
        return 2 + Math.round(this.currentStage * 4 / Math.max(1, this.currentScore.stages.length - 1));
    }

    private rowNotes(layer: ValidLayer, row: ValidRow, event: GridEvent, chord: Chord, level: number, modifiers: Modifiers, melodyNote: number | null): ConductorNote[] {
        const key = this.currentScore.key;
        const symbol = event.symbol;
        const octaveShift = 12 * (layer.octave + row.octave);
        const root = chordNote(key, chord, 0) + octaveShift;

        if (layer.voice === 'drums') {
            const velocity = row.velocity * drumVelocities[symbol];
            // Stuttered drum hits don't get quieter.
            return repeat(modifiers.stutter, event.length, (offset, length) =>
                ({ offset, length, velocity, pitches: [], level, drum: row.drum!, semitones: modifiers.semitones }));
        }

        let melodyPitch: number | null = null;
        if (symbol === 'M') {
            if (melodyNote === null) {
                return [];
            }
            melodyPitch = (row.harmony ? shiftInKey(key, melodyNote, row.harmony) : melodyNote) + octaveShift;
        }

        // Each note, with which note of the chord it is (counted from 1), so a damage rule can move just one of them.
        // A named note plays as written, moved only by the row's octave.
        const namedPitch = noteNameToMidi(symbol);
        const chordNotes: [number, number][] = melodyPitch !== null
            ? [[1, melodyPitch]]
            : namedPitch !== null
                ? [[1, namedPitch + 12 * row.octave]]
                : [[Number(symbol), chordNote(key, chord, Number(symbol) - 1) + octaveShift]];

        for (const shift of modifiers.shifts) {
            for (const note of chordNotes) {
                if (!shift.only || note[0] === shift.only) {
                    note[1] += shift.semitones;
                }
            }
        }
        for (const add of modifiers.adds) {
            chordNotes.push([0, root + add]);
        }

        const pitches = chordNotes.map(note => note[1]);
        return repeat(modifiers.stutter, event.length, (offset, length, scale) => {
            const noteVelocity = row.velocity * scale;
            // Each note plays on its own, the added ones quieter.
            return pitches.map((pitch, index) => ({ offset, length, velocity: index ? noteVelocity * 0.6 : noteVelocity, pitches: [pitch], level }));
        });
    }

    /** A card play's flourish: a quick run up the chord, or a snare roll. */
    private flourish(layer: ValidLayer, chord: Chord, level: number): ConductorNote[] {
        const key = this.currentScore.key;
        const octaveShift = 12 * layer.octave;
        const notes: ConductorNote[] = [];
        const count = layer.voice === 'drums' ? 8 : 4;

        for (let i = 0; i < count; i++) {
            const offset = i / 2;
            if (layer.voice === 'drums') {
                notes.push({ offset, length: 0.5, velocity: 0.3 + i * 0.08, pitches: [], level, drum: 'snare', semitones: 0 });
            } else {
                const pitch = chordNote(key, chord, [0, 2, 4, 7][i]) + octaveShift;
                notes.push({ offset, length: 0.5, velocity: 0.6, pitches: [pitch], level: Math.max(level, 3) });
            }
        }
        return notes;
    }

    private advance(duration: number) {
        this.position++;
        for (const state of this.layers.values()) {
            state.hit *= Math.exp(-duration / hitFadeSeconds);
        }
        this.currentHeat *= Math.exp(-duration / this.currentScore.buildUp.heat.fade);
    }

    private addHeat(kind: 'card' | 'hit' | 'shots', share = 1) {
        if (this.buildUpEnabled) {
            this.currentHeat = Math.min(1, this.currentHeat + this.currentScore.buildUp.heat[kind] * share);
        }
    }

    private nextBeat() {
        return Math.ceil(this.position / stepsPerBeat) * stepsPerBeat;
    }

    private layerScore(id: LayerId) {
        return this.currentScore.layers.find(layer => layer.id === id)!;
    }

    private silentStep(duration: number, overrides: Partial<Pick<ConductorStep, 'held' | 'finished' | 'fade'>>): ConductorStep {
        const score = this.currentScore;
        const statuses = this.layerStatuses(this.position, this.outroFrom >= 0 && this.position >= this.outroFrom);
        const section = score.stages[this.currentStage];
        return {
            position: this.position,
            duration,
            held: false,
            finished: false,
            fade: null,
            layers: statuses.map(status => ({ ...status, trim: 0, gate: null, notes: [] })),
            melody: [],
            ceiling: this.ceiling(this.position),
            heat: this.currentHeat,
            stage: this.currentStage,
            inOutro: this.outroFrom >= 0,
            chords: section.chords.map(chord => chord.name),
            chordIndex: 0,
            stepInBar: this.position % stepsPerBar,
            ...overrides,
        };
    }
}

function toModifiers(rules: readonly ValidDamageRule[]): Modifiers {
    const modifiers: Modifiers = { shifts: [], adds: [], stutter: false, drop: false, late: 0, semitones: 0 };
    for (const rule of rules) {
        switch (rule.change) {
            case 'shift':
                modifiers.shifts.push({ semitones: rule.semitones, only: rule.only });
                modifiers.semitones += rule.semitones;
                break;
            case 'add':
                modifiers.adds.push(rule.semitones);
                break;
            case 'stutter':
                modifiers.stutter = true;
                break;
            case 'drop':
                modifiers.drop = true;
                break;
            case 'late':
                modifiers.late = 1;
                break;
        }
    }
    return modifiers;
}

/** A note as written, or stuttered: three quick, slightly quieter repeats, half a step apart. */
function repeat<T>(stutter: boolean, length: number, make: (offset: number, length: number, velocityScale: number) => T | T[]): T[] {
    if (!stutter) {
        return [make(0, length, 1)].flat() as T[];
    }
    return [0, 0.5, 1].flatMap(offset => [make(offset, 0.5, 0.85)].flat() as T[]);
}

function playsInStage(row: ValidRow, stage: number) {
    return stage >= row.firstStage && stage <= row.lastStage;
}

/** The nearest `count` notes of a chord below a pitch, highest first, leaving out the pitch's own note. */
function chordNotesBelow(key: Key, chord: Chord, pitch: number, count: number) {
    const pitchClasses = new Set([0, 2, 4].map(note => ((chordNote(key, chord, note) % 12) + 12) % 12));
    const notes: number[] = [];
    for (let below = pitch - 1; notes.length < count && below > pitch - 24; below--) {
        const pitchClass = ((below % 12) + 12) % 12;
        if (pitchClasses.has(pitchClass) && pitchClass !== ((pitch % 12) + 12) % 12) {
            notes.push(below);
        }
    }
    return notes;
}

function hasNoteAt(layer: ValidLayer, rule: ValidDamageRule, level: number, stage: number) {
    return layer.rows.some(row => level >= row.min && level <= row.max && playsInStage(row, stage) && row.events.some(event => event.step % stepsPerBar === rule.step));
}
