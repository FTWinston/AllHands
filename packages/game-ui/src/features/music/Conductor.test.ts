import { beforeEach, describe, expect, it } from 'vitest';
import { Conductor, stepsPerBar, type ConductorStep } from './Conductor';
import { getBand, getSong } from './musicRegistry';
import { registerGameMusic } from './scores/music';
import { defineSong, layerIds, type LayerId } from './types/Score';
import { validateScore } from './utils/validateScore';
import type { Score } from './types/ValidScore';

registerGameMusic();

function scoreFor(songId: string) {
    const { score, errors } = validateScore(getBand('orchestra')!, getSong(songId)!);
    expect(errors).toEqual([]);
    return score!;
}

function run(conductor: Conductor, steps: number) {
    const results: ConductorStep[] = [];
    for (let i = 0; i < steps; i++) {
        results.push(conductor.step());
    }
    return results;
}

const layer = (step: ConductorStep, id: LayerId) => step.layers.find(layer => layer.id === id)!;
const levels = (step: ConductorStep) => Object.fromEntries(step.layers.map(layer => [layer.id, layer.level]));

function setAll(conductor: Conductor, power: number) {
    for (const id of layerIds) {
        conductor.setPower(id, power);
    }
}

describe('Conductor', () => {
    let score: Score;

    beforeEach(() => {
        score = scoreFor('shakedown');
    });

    describe('build-up', () => {
        it('raises the ceiling a level every 4 bars, up to 3', () => {
            const conductor = new Conductor(score);
            setAll(conductor, 5);
            const steps = run(conductor, 12 * stepsPerBar);
            const ceilingAtBar = (bar: number) => steps[bar * stepsPerBar].ceiling;
            expect([0, 3, 4, 7, 8, 11].map(ceilingAtBar)).toEqual([1, 1, 2, 2, 3, 3]);
        });

        it('holds each layer under the ceiling', () => {
            const conductor = new Conductor(score);
            setAll(conductor, 5);
            expect(Object.values(levels(conductor.step()))).toEqual([1, 1, 1, 1, 1, 1]);
            expect(layer(conductor.step(), 'helm').reason).toBe('ceiling');
        });

        it('lifts the ceiling with heat, which fades', () => {
            const conductor = new Conductor(score);
            setAll(conductor, 5);
            conductor.shotsFired();
            conductor.shotsFired();
            const [first] = run(conductor, 1);
            expect(first.heat).toBeCloseTo(0.7);
            expect(first.ceiling).toBe(5);

            // 15 seconds of steps later, the heat has faded to about a third.
            const later = run(conductor, Math.round(15 / conductor.stepDuration)).at(-1)!;
            expect(later.heat).toBeCloseTo(0.7 / Math.E, 1);
            expect(later.ceiling).toBe(2);
        });

        it('lets only the two highest layers above the background level', () => {
            const conductor = new Conductor(score);
            conductor.shotsFired();
            conductor.shotsFired();
            conductor.shotsFired();
            setAll(conductor, 2);
            conductor.setPower('tactical', 5);
            conductor.setPower('science', 4);
            conductor.setPower('hull', 3);
            const step = conductor.step();
            expect(levels(step)).toEqual({ reactor: 2, helm: 2, tactical: 5, science: 4, engineer: 2, hull: 2 });
            expect(layer(step, 'hull').reason).toBe('background');
        });

        it('lets crew layers lead when powers are level, taking turns every 4 bars', () => {
            const conductor = new Conductor(score);
            conductor.shotsFired();
            conductor.shotsFired();
            conductor.shotsFired();
            setAll(conductor, 4);
            const leaders = (step: ConductorStep) => step.layers.filter(layer => layer.level > score.buildUp.background).map(layer => layer.id);
            const steps = run(conductor, 4 * stepsPerBar + 1);
            const first = leaders(steps[0]);
            expect(first).toHaveLength(2);
            expect(first).not.toContain('reactor');
            expect(first).not.toContain('hull');
            expect(leaders(steps[4 * stepsPerBar - 1])).toEqual(first);
            expect(leaders(steps[4 * stepsPerBar])).not.toEqual(first);
        });

        it('can be turned off, so every layer plays at its power', () => {
            const conductor = new Conductor(score, { buildUp: false });
            for (const [index, id] of layerIds.entries()) {
                conductor.setPower(id, index + 1);
            }
            expect(levels(conductor.step())).toEqual({ reactor: 1, helm: 2, tactical: 3, science: 4, engineer: 5, hull: 6 });
        });
    });

    describe('cards', () => {
        it('boost a crew layer two levels for a bar from the next beat, past the ceiling and background, with a flourish', () => {
            const conductor = new Conductor(score);
            setAll(conductor, 3);
            run(conductor, 2);
            expect(conductor.playCard('science')).toBe(true);

            const steps = run(conductor, 20);
            // The card's heat lifts the ceiling to 2. Steps 2 and 3 aren't boosted yet; the next beat is step 4.
            expect(layer(steps[1], 'science').level).toBe(2);
            expect(layer(steps[2], 'science')).toMatchObject({ level: 4, reason: 'card' });
            expect(layer(steps[17], 'science').level).toBe(4);
            expect(layer(steps[18], 'science').level).toBe(2);

            const flourish = layer(steps[2], 'science').notes;
            expect(flourish.map(note => note.offset)).toEqual(expect.arrayContaining([0, 0.5, 1, 1.5]));
            expect(steps[2].heat).toBeCloseTo(0.15, 1);
        });

        it('don\'t boost the reactor or hull', () => {
            const conductor = new Conductor(score);
            expect(conductor.playCard('reactor')).toBe(false);
            expect(conductor.playCard('hull')).toBe(false);
            expect(conductor.heat).toBe(0);
        });
    });

    describe('damage', () => {
        function damagedStep(id: LayerId, power: number, damage: number, stepInBar: number) {
            const conductor = new Conductor(score, { buildUp: false });
            setAll(conductor, 0);
            conductor.setPower(id, power);
            conductor.setDamage(id, damage);
            return layer(run(conductor, stepInBar + 1)[stepInBar], id);
        }

        it('drops beat 4 of tactical at power 5 above 65% damage', () => {
            expect(damagedStep('tactical', 5, 0.6, 12).notes).not.toEqual([]);
            expect(damagedStep('tactical', 5, 0.7, 12).notes).toEqual([]);
        });

        it('shifts helm\'s note on beat 1+ up a semitone above 35% damage', () => {
            const clean = damagedStep('helm', 3, 0.3, 2).notes[0].pitches[0];
            expect(damagedStep('helm', 3, 0.4, 2).notes[0].pitches[0]).toBe(clean + 1);
        });

        it('bends the second hit of each reactor pair: a semitone down above 20% damage, then a tritone up above 50%', () => {
            const clean = damagedStep('reactor', 1, 0, 2).notes[0].pitches[0];
            expect(damagedStep('reactor', 1, 0.25, 2).notes[0].pitches[0]).toBe(clean - 1);
            expect(damagedStep('reactor', 1, 0.55, 2).notes[0].pitches[0]).toBe(clean + 6);
        });

        it('stutters helm\'s beat 4 above 50% damage', () => {
            const notes = damagedStep('helm', 3, 0.55, 12).notes;
            expect(notes.map(note => note.offset)).toEqual([0, 0.5, 1]);
            expect(notes[0].velocity).toBeCloseTo(0.45 * 0.85);
        });

        it('cuts a layer out on its beat above its rule damage', () => {
            const song = { ...getSong('shakedown')!, layers: { reactor: {
                voice: 'sampled' as const,
                instrument: getBand('orchestra')!.layers.science.instrument,
                rows: [{ levels: '1+' as const, grid: '| 1--- ---- ---- ---- |' }],
                damage: [{ above: 35, beat: '2+' as const, change: 'cut' as const }],
            } } };
            const { score: cutting } = validateScore(getBand('orchestra')!, song);
            const gateAt = (damage: number) => {
                const conductor = new Conductor(cutting!, { buildUp: false });
                conductor.setPower('reactor', 3);
                conductor.setDamage('reactor', damage);
                return layer(run(conductor, 7)[6], 'reactor').gate;
            };
            expect(gateAt(0.3)).toBeNull();
            expect(gateAt(0.4)).toEqual({ close: 0, open: 0.85 });
        });

        it('breaks up the hull\'s rhythm, even at power 1, without losing its beat: its downbeat stutters, then stumbles', () => {
            expect(damagedStep('hull', 1, 0.1, 0).notes.map(note => note.offset)).toEqual([0]);
            expect(damagedStep('hull', 1, 0.25, 0).notes.map(note => note.offset)).toEqual([0, 0.5, 1]);
            // Above 80%, it's a sixteenth late too.
            expect(damagedStep('hull', 1, 0.85, 0).notes.map(note => note.offset)).toEqual([1, 1.5, 2]);
        });

        it('says which rules are active, and which have a note to change', () => {
            const status = damagedStep('helm', 1, 0.6, 0);
            expect(status.activeRules).toEqual([true, true, true, false, false]);
            // At intensity 1, helm only plays on beats 1 and 3.
            expect(status.rulesWithNotes).toEqual([true, false, false, false, true]);
        });
    });

    describe('hits', () => {
        it('stutter the hit layer for a beat from the next one, with temporary damage that fades, and add heat', () => {
            const conductor = new Conductor(score, { buildUp: true });
            setAll(conductor, 3);
            run(conductor, 1);
            conductor.hit('engineer');

            const steps = run(conductor, 40);
            expect(layer(steps[2], 'engineer').gate).toBeNull();
            expect(steps.slice(3, 7).map(step => layer(step, 'engineer').gate)).toEqual(Array(4).fill({ close: 0.5, open: 1 }));
            expect(layer(steps[7], 'engineer').gate).toBeNull();

            expect(layer(steps[0], 'engineer').damage).toBeCloseTo(60);
            expect(layer(steps[39], 'engineer').damage).toBeLessThan(5);
            expect(steps[0].heat).toBeCloseTo(0.3);
        });

        it('do less temporary damage, and add less heat, when weaker', () => {
            const conductor = new Conductor(score, { buildUp: true });
            setAll(conductor, 3);
            run(conductor, 1);
            conductor.hit('engineer', 0.5);
            const [step] = run(conductor, 1);
            expect(layer(step, 'engineer').damage).toBeCloseTo(30);
            expect(step.heat).toBeCloseTo(0.15);
        });

        it('play no impact of their own: only the hit layer changes, through its damage rules', () => {
            const conductor = new Conductor(score, { buildUp: false });
            const unhit = new Conductor(score, { buildUp: false });
            run(conductor, 1);
            run(unhit, 1);
            conductor.hit('helm');
            const notes = (steps: ConductorStep[]) => steps.flatMap(step => [...step.melody, ...step.layers.filter(layer => layer.id !== 'helm').flatMap(layer => layer.notes)]);
            expect(notes(run(conductor, 8))).toEqual(notes(run(unhit, 8)));
        });
    });

    describe('progress', () => {
        it('changes chords and melody only at a bar line', () => {
            const conductor = new Conductor(score);
            const [first] = run(conductor, 4);
            expect(first.chords).toEqual(['Dm', 'Dm', 'Dm', 'Dm']);
            expect(first.melody).toEqual([]);

            conductor.setStage(2);
            const steps = run(conductor, 16);
            expect(steps[11].stage).toBe(0);
            expect(steps[12]).toMatchObject({ stage: 2, chords: ['Dm', 'Bb', 'F', 'C'], chordIndex: 1, stepInBar: 0 });
        });

        it('plays the stage\'s melody, adding a harmony at the later stages', () => {
            const conductor = new Conductor(score);
            conductor.setStage(4);
            const [first] = run(conductor, 1);
            expect(first.melody.map(note => note.pitches[0])).toEqual([74, 70]);
        });

        it('plays a melody part as chords, the chord notes nearest below each melody note', () => {
            // Sunward's cellos, an octave down, with two chord notes under each: its first note, B4, over E minor.
            const conductor = new Conductor(scoreFor('sunward'));
            const [first] = run(conductor, 1);
            expect(first.melody.map(note => note.pitches)).toEqual([[59, 55, 52]]);
        });

        it('plays a melody part\'s own note harder than its chord notes, by its lead', () => {
            // Spin Match's organ, 6 dB harder: E5, an octave down, over A minor's C and A.
            const conductor = new Conductor(scoreFor('spinMatch'));
            const [first] = run(conductor, 1);
            expect(first.melody.map(note => note.pitches)).toEqual([[64], [60, 57]]);
            expect(first.melody[0].velocity / first.melody[1].velocity).toBeCloseTo(10 ** (6 / 20));
        });

        it('plays Spin Match\'s chorale motif in semibreves in stage 0, then in crotchets in stage 1', () => {
            const chorale = (stage: number) => {
                const conductor = new Conductor(scoreFor('spinMatch'));
                conductor.setStage(stage);
                // The tune's own note comes first, played harder than the chord under it.
                return run(conductor, stepsPerBar).flatMap((step, index) => step.melody.slice(0, 1).map(note => [index, note.length, note.pitches[0]]));
            };
            // E5, an octave down, held for the bar.
            expect(chorale(0)).toEqual([[0, 16, 64]]);
            // E5 D5 E5 C5, an octave down, each let go a 16th early.
            expect(chorale(1)).toEqual([[0, 3, 64], [4, 3, 62], [8, 3, 64], [12, 3, 60]]);
        });

        it('drops Spin Match\'s chorale to three stabs for two bars in stage 3, with the intense violins playing along', () => {
            const conductor = new Conductor(scoreFor('spinMatch'), { buildUp: false });
            conductor.setStage(3);
            conductor.setPower('science', 5);
            run(conductor, 4 * stepsPerBar);
            const steps = run(conductor, 2 * stepsPerBar);

            // C5 and D5, an octave down, on each bar's downbeat, then a D5 pickup on the last half-beat.
            const chorale = steps.flatMap((step, index) => step.melody.slice(0, 1).map(note => [index, note.pitches[0]]));
            expect(chorale).toEqual([[0, 60], [16, 62], [30, 62]]);
            // The violins play the same, as written, alongside their pulse.
            const violins = steps.flatMap((step, index) => layer(step, 'science').notes.flatMap(note => note.pitches).filter(pitch => pitch === 72 || pitch === 74).map(pitch => [index, pitch]));
            expect(violins).toEqual([[0, 72], [16, 74], [30, 74]]);
        });

        it('plays rows only in their stages, including those a song adds to the band\'s layers', () => {
            const song = defineSong({
                name: 'Stage rows',
                tempo: 100,
                key: 'D minor',
                stages: [{ chords: 'Dm' }, { chords: 'Dm' }, { chords: 'Dm' }],
                outro: { chords: 'Dm' },
                layers: { helm: { voice: 'sampled', instrument: getBand('orchestra')!.layers.helm.instrument, rows: [{ levels: '1+', stages: '0', grid: '| 1... .... .... .... |' }], damage: [] } },
                rows: { science: [{ levels: '1+', stages: '1+', grid: '| .... 5... .... .... |' }] },
            });
            const { score: staged } = validateScore(getBand('orchestra')!, song);
            const conductor = new Conductor(staged!, { buildUp: false });
            setAll(conductor, 1);
            const notesAt = (steps: ConductorStep[], id: LayerId) => steps.flatMap((step, index) => layer(step, id).notes.length ? [index] : []);
            const science = (steps: ConductorStep[]) => notesAt(steps, 'science').filter(step => step === 4);

            const first = run(conductor, 16);
            expect(notesAt(first, 'helm')).toEqual([0]);
            expect(science(first)).toEqual([]);

            conductor.setStage(2);
            const later = run(conductor, 16);
            expect(notesAt(later, 'helm')).toEqual([]);
            expect(science(later)).toEqual([4]);
        });

        it('plays named notes as written, whatever the chord, and only the song\'s rows where it replaces the band\'s', () => {
            const song = defineSong({
                name: 'Named notes',
                tempo: 100,
                key: 'E minor',
                stages: [{ chords: 'Em' }, { chords: 'C' }],
                outro: { chords: 'Em' },
                rows: { helm: [{ levels: '1+', stages: '1', vel: 0.5, grid: '| B4-.. .... G4-.. .... |' }] },
                replaceRows: { helm: '1' },
            });
            const { score: named } = validateScore(getBand('orchestra')!, song);
            const conductor = new Conductor(named!, { buildUp: false });
            setAll(conductor, 1);
            const helmNotes = (steps: ConductorStep[]) => steps.flatMap((step, index) => layer(step, 'helm').notes.map(note => [index, ...note.pitches]));

            // The band's harp, at intensity 1, plays the chord's root and fifth: E and B over E minor.
            expect(helmNotes(run(conductor, 16))).toEqual([[0, 64], [8, 71]]);

            // Over C, the song's B4 and G4 replace it.
            conductor.setStage(1);
            expect(helmNotes(run(conductor, 16))).toEqual([[0, 71], [8, 67]]);
        });

        it.each([
            ['helm', 0], ['helm', 3], ['science', 2], ['science', 4], ['tactical', 3], ['tactical', 4],
        ] as const)('plays only notes of each bar\'s chord in Sunward\'s figure, on the %s in stage %i', (id, stage) => {
            const chordTones: Record<string, number[]> = { Em: [4, 7, 11], C: [0, 4, 7], G: [7, 11, 2], D: [2, 6, 9] };
            for (let power = 1; power <= 5; power++) {
                const conductor = new Conductor(scoreFor('sunward'), { buildUp: false });
                conductor.setStage(stage);
                conductor.setPower(id, power);
                const steps = run(conductor, 16 * 8).slice(16 * 4);
                expect(steps.every(step => step.stage === stage)).toBe(true);
                const wrong = steps.flatMap(step => layer(step, id).notes.flatMap(note => note.pitches)
                    .filter(pitch => !chordTones[step.chords[step.chordIndex]].includes(pitch % 12))
                    .map(pitch => `${step.chords[step.chordIndex]} ${pitch}`));
                expect(layer(steps[0], id).level).toBe(power);
                expect(wrong).toEqual([]);
            }
        });

        it.each([0, 1, 2, 3, 4])('runs Spin Match\'s harp chromatically up into each bar\'s root at its highest intensities, in stage %i', (stage) => {
            // Intensity 5 from power; 6 and 7 from a card's boost, for a bar.
            for (const [intensity, power, boosted, runLength] of [[5, 5, false, 4], [6, 4, true, 8], [7, 5, true, 12]] as const) {
                const conductor = new Conductor(scoreFor('spinMatch'), { buildUp: false });
                conductor.setStage(stage);
                conductor.setPower('helm', power);
                run(conductor, 4 * stepsPerBar);

                const bars: ConductorStep[][] = [];
                for (let bar = 0; bar < 5; bar++) {
                    if (boosted) {
                        conductor.playCard('helm');
                    }
                    bars.push(run(conductor, stepsPerBar));
                }

                const harp = (step: ConductorStep) => layer(step, 'helm').notes.flatMap(note => note.pitches);
                for (let bar = 0; bar < 4; bar++) {
                    const steps = bars[bar];
                    expect(layer(steps[1], 'helm').level).toBe(intensity);
                    const runNotes = steps.slice(stepsPerBar - runLength).map(step => harp(step));
                    expect(runNotes.every(pitches => pitches.length === 1)).toBe(true);
                    const pitches = runNotes.flat();
                    expect(pitches.slice(1).map((pitch, i) => pitch - pitches[i])).toEqual(Array(runLength - 1).fill(1));
                    expect(harp(bars[bar + 1][0])).toContain(pitches.at(-1)! + 1);
                }
            }
        });

        it('holds at the last stage', () => {
            const conductor = new Conductor(score);
            conductor.setStage(20);
            expect(conductor.step().stage).toBe(4);
        });
    });

    describe('the outro', () => {
        function endedAt(conductor: Conductor, steps: number) {
            run(conductor, steps);
            conductor.end('success');
            return run(conductor, 6 * stepsPerBar);
        }

        it('starts at the next bar, with its own chords, then plays only end rows in its last bar', () => {
            const conductor = new Conductor(score, { buildUp: false });
            setAll(conductor, 5);
            const steps = endedAt(conductor, 5);
            expect(steps[10].inOutro).toBe(false);
            expect(steps[11]).toMatchObject({ inOutro: true, chords: ['Bb', 'C', 'D'], chordIndex: 0 });

            const lastBar = steps.slice(11 + 2 * stepsPerBar, 11 + 3 * stepsPerBar);
            const notes = lastBar.flatMap((step, offset) => step.layers.flatMap(layer => layer.notes.map(note => ({ id: layer.id, offset, note }))));
            // Each layer's end row: e.g. engineering's held root, half a bar longer than written.
            expect(notes.filter(note => note.id === 'engineer')).toMatchObject([{ offset: 0, note: { length: 24 } }]);
            expect(notes.filter(note => note.id === 'helm').map(note => note.offset)).toEqual([0, 1, 2, 3, 4]);
        });

        it('then fades out over a quiet bar, and finishes', () => {
            const conductor = new Conductor(score);
            const steps = endedAt(conductor, 16);
            const quietBar = steps.slice(3 * stepsPerBar, 4 * stepsPerBar);
            expect(quietBar[0].fade).toBe('end');
            expect(quietBar.every(step => step.layers.every(layer => !layer.notes.length) && !step.finished)).toBe(true);
            expect(steps[4 * stepsPerBar].finished).toBe(true);
            expect(conductor.finished).toBe(true);
        });

        it('holds every layer at the background level after a failure', () => {
            const conductor = new Conductor(score, { buildUp: false });
            setAll(conductor, 5);
            run(conductor, 16);
            conductor.end('failure');
            const [step] = run(conductor, 1);
            expect(Object.values(levels(step))).toEqual([2, 2, 2, 2, 2, 2]);
            expect(layer(step, 'tactical').reason).toBe('outro');
        });

        it('ignores cards once it has started', () => {
            const conductor = new Conductor(score);
            conductor.end('success');
            expect(conductor.playCard('helm')).toBe(false);
        });
    });

    describe('pausing', () => {
        it('fades out over a beat, holds its place and the heat, then resumes at the next bar', () => {
            const conductor = new Conductor(score);
            setAll(conductor, 3);
            run(conductor, 5);
            conductor.shotsFired();
            conductor.setPaused(true);

            const fading = run(conductor, 4);
            expect(fading[0]).toMatchObject({ fade: 'pause', position: 5, held: false });
            expect(fading[3].position).toBe(8);

            const held = run(conductor, 50);
            expect(held.every(step => step.held && step.position === 9 && !step.layers.some(layer => layer.notes.length))).toBe(true);
            const heat = conductor.heat;
            expect(heat).toBeGreaterThan(0.3);

            conductor.setPaused(false);
            const [resumed] = run(conductor, 1);
            expect(resumed).toMatchObject({ fade: 'resume', position: 16, held: false, stepInBar: 0 });
            expect(resumed.heat).toBe(heat);
        });
    });

    describe('pausing and the outro', () => {
        it('starts the outro as it resumes, if the encounter ended while paused', () => {
            const conductor = new Conductor(score);
            run(conductor, 5);
            conductor.setPaused(true);
            run(conductor, 20);
            conductor.end('success');
            expect(run(conductor, 10).every(step => step.held)).toBe(true);

            conductor.setPaused(false);
            const [resumed] = run(conductor, 1);
            expect(resumed).toMatchObject({ fade: 'resume', position: stepsPerBar, inOutro: true, chordIndex: 0 });
        });

        it('carries on with the outro at the next bar, rather than starting it again, if paused partway through', () => {
            const conductor = new Conductor(score);
            run(conductor, 5);
            conductor.end('success');
            run(conductor, 11 + 2);
            conductor.setPaused(true);
            run(conductor, 20);

            conductor.setPaused(false);
            const [resumed] = run(conductor, 1);
            expect(resumed).toMatchObject({ fade: 'resume', position: 2 * stepsPerBar, inOutro: true, chordIndex: 1 });
        });

        it('fades the quiet bar out even if it resumes into it', () => {
            const conductor = new Conductor(score);
            conductor.end('success');
            const chordCount = score.outro.chords.length;
            run(conductor, (chordCount - 1) * stepsPerBar + 4);
            conductor.setPaused(true);
            run(conductor, 20);

            conductor.setPaused(false);
            const [resumed] = run(conductor, 1);
            expect(resumed).toMatchObject({ position: chordCount * stepsPerBar, fade: 'end' });
        });

        it('finishes as it resumes, if paused during the quiet bar', () => {
            const conductor = new Conductor(score);
            conductor.end('success');
            run(conductor, score.outro.chords.length * stepsPerBar + 4);
            conductor.setPaused(true);
            run(conductor, 20);
            expect(conductor.finished).toBe(false);

            conductor.setPaused(false);
            expect(conductor.step().finished).toBe(true);
            expect(conductor.finished).toBe(true);
        });
    });

    describe('changing song', () => {
        it('waits for the next bar, then starts the build-up over', () => {
            const conductor = new Conductor(score);
            setAll(conductor, 5);
            run(conductor, 8 * stepsPerBar + 3);
            conductor.changeSong(scoreFor('ionStorm'));
            const steps = run(conductor, 14);
            expect(steps[12]).toMatchObject({ ceiling: 3, chords: ['Dm', 'Dm', 'Dm', 'Dm'] });
            expect(steps[13]).toMatchObject({ ceiling: 1, chords: ['Em', 'Em', 'Em', 'Em'], chordIndex: 0 });
            expect(conductor.stepDuration).toBeCloseTo(60 / 118 / 4);
        });

        it('swaps a hot-reloaded score in straight away', () => {
            const conductor = new Conductor(score);
            run(conductor, 3);
            conductor.setScore({ ...score, tempo: 120 });
            expect(conductor.step().duration).toBeCloseTo(60 / 120 / 4);
        });
    });
});
