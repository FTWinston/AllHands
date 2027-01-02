import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { describe, expect, it } from 'vitest';
import { simulate } from './simulate';
import { testConfig } from './testConfig';
import type { RunConfig, RunResult } from './types';

let played: RunResult | undefined;

/** The fight that `testConfig` describes, only played once, as several tests look at different parts of how it went. */
const playedFight = () => played ??= simulate(testConfig());

// None of these say who should win, as that changes with the tuning. Each plays whole fights, so takes a few seconds, and longer on a busy computer,
// so the longest are in files of their own (`simulate.*.test.ts`), which run at the same time as these.
describe('an encounter played by crew bots', { timeout: 60_000 }, () => {
    it('goes the same way every time with the same seed, and otherwise with another', () => {
        const first = playedFight();

        expect(simulate(testConfig())).toEqual(first);
        expect(simulate(testConfig({ seed: 4 })).trace).not.toEqual(first.trace);
    });

    it('has every station doing something, without anything going wrong', () => {
        const { trace, cards, problems, damageDealt } = playedFight();

        for (const role of crewRoleNames) {
            expect(trace.some(line => line.includes(`s ${role} [`) && !line.endsWith('REFUSED'))).toBe(true);
            expect(Object.values(cards).some(tally => tally.role === role && tally.played > 0)).toBe(true);
        }
        expect(damageDealt).toBeGreaterThan(0);
        expect(problems).toEqual({});
    });

    it('accounts for every card drawn', () => {
        const { cards } = playedFight();

        for (const [type, tally] of Object.entries(cards)) {
            // One that comes straight back to the hand is played more often than it's drawn.
            expect(tally.played + tally.spent + tally.discarded + tally.taken + tally.held, type).toBeGreaterThanOrEqual(tally.drawn);
        }
    });

    it('counts every play, including of cards that come back to the hand after being played', () => {
        // Not every fight has a card come back, and which do changes with the cards' tuning, so it's enough that one of these does.
        const cameBack = [2, 3, 6].map((seed) => {
            const { cards, trace } = simulate(testConfig({ seed, maxSeconds: 60 }));
            const played = trace.filter((line) => {
                const [, message] = /\] playCard (\{.*\})$/.exec(line) ?? [];
                const targetId = message && (JSON.parse(message) as { targetId: string }).targetId;
                return targetId !== undefined && !targetId.startsWith('charge:') && targetId !== 'repair' && targetId !== 'discard';
            });

            const tallies = Object.values(cards);
            expect(tallies.reduce((total, tally) => total + tally.played, 0)).toBe(played.length);
            return tallies.some(({ played: times, drawn }) => times > drawn);
        });

        expect(cameBack).toContain(true);
    });

    it('is given up on when it takes too long', () => {
        expect(simulate(testConfig({ maxSeconds: 5 }))).toMatchObject({ outcome: 'timeout', seconds: 5 });
    });

    it('reports an encounter that can\'t be started, rather than throwing', () => {
        const result = simulate(testConfig({ encounterId: 'noSuchEncounter' as RunConfig['encounterId'] }));

        expect(result.outcome).toBe('crash');
        expect(Object.keys(result.problems)).toHaveLength(1);
    });

    it('has a slower crew when it\'s less skilled', () => {
        const actions = (skill: number) => simulate(testConfig({ skill, maxSeconds: 25 })).trace.length;

        expect(actions(0)).toBeLessThan(actions(1));
    });
});
