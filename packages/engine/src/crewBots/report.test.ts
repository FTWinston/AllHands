import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { describe, expect, it } from 'vitest';
import { formatReport, getSuccessRange, summarise } from './report';
import type { CardTally, RunResult } from './types';

const [card] = playerShipSetup.helm.cards;

const tally = (overrides: Partial<CardTally>): CardTally => ({
    role: 'helm', drawn: 0, played: 0, spent: 0, discarded: 0, taken: 0, held: 0, neverPlayable: 0, refusals: 0, shots: 0, playableSeconds: 0, blockedSeconds: {}, ...overrides,
});

const result = (overrides: Partial<RunResult>): RunResult => ({
    encounterId: 'skirmish', elite: false, seed: 1, outcome: 'success', score: 1, seconds: 60, hullTaken: 0, shieldTaken: 0, systemDamageTaken: 0, damageDealt: 0,
    cards: {}, prompts: [], problems: {}, trace: [], ...overrides,
});

describe('the crew bots\' report', () => {
    it('averages each encounter\'s runs, keeping its elite form apart', () => {
        const { encounters } = summarise([result({ seconds: 60 }), result({ seconds: 100, outcome: 'lost', seed: 2 }), result({ elite: true })]);

        expect(encounters).toMatchObject([
            { encounter: 'skirmish', runs: 2, seconds: 80, outcomes: { success: 1, lost: 1 } },
            { encounter: 'skirmish:elite', runs: 1 },
        ]);
    });

    it('leaves runs that crashed out of the averages, and the success rate', () => {
        const crash = result({ outcome: 'crash', score: 0, seconds: 0 });
        const report = summarise([result({ score: 0.5 }), result({ outcome: 'lost', score: 0 }), crash]);

        expect(report.encounters).toMatchObject([{ runs: 3, seconds: 60, score: 0.25, outcomes: { success: 1, lost: 1, crash: 1 } }]);
        const [low, high] = getSuccessRange(1, 2);
        expect(formatReport(report, '')).toContain(`${Math.round(low * 100)}–${Math.round(high * 100)}%`);

        expect(formatReport(summarise([crash]), '')).not.toContain('NaN');
    });

    it('adds up what became of each card, without changing the results', () => {
        const runs = [
            result({ cards: { [card]: tally({ drawn: 2, played: 1, blockedSeconds: { damaged: 3 } }) } }),
            result({ cards: { [card]: tally({ drawn: 3, played: 3, blockedSeconds: { damaged: 4, noTarget: 1 } }) } }),
        ];

        expect(summarise(runs).cards).toMatchObject([{ card, drawn: 5, played: 4, blockedSeconds: { damaged: 7, noTarget: 1 } }]);
        expect(runs[0].cards[card]?.drawn).toBe(2);
    });

    it('says which cards the bots saw no use for, and which could never be played', () => {
        const noUse = tally({ drawn: 5, played: 1, playableSeconds: 5, blockedSeconds: { pointless: 90 } });
        const never = tally({ drawn: 4, neverPlayable: 4, blockedSeconds: { refused: 90 } });

        expect(summarise([result({ cards: { [card]: noUse } })])).toMatchObject({ noUseSeen: [card], neverPlayable: [] });
        expect(summarise([result({ cards: { [card]: never } })])).toMatchObject({ noUseSeen: [], neverPlayable: [card] });
    });

    it('says how to replay the first run that showed each problem', () => {
        const report = summarise([result({ seed: 4, problems: { 'it broke': 2 } }), result({ seed: 5, problems: { 'it broke': 1 } })]);

        expect(report.problems).toEqual([{ problem: 'it broke', count: 3, runs: 2, example: 'skirmish --seed 4' }]);
        expect(formatReport(report, '')).toContain('| it broke | 3 | 2 | skirmish --seed 4 |');
    });

    it('is honest about how little a few runs say', () => {
        const [low, high] = getSuccessRange(2, 4);
        expect(low).toBeLessThan(0.2);
        expect(high).toBeGreaterThan(0.8);

        const [lowOfMany, highOfMany] = getSuccessRange(200, 400);
        expect(highOfMany - lowOfMany).toBeLessThan(0.1);
        expect(getSuccessRange(0, 4)[0]).toBe(0);
        expect(getSuccessRange(4, 4)[1]).toBe(1);
    });
});
