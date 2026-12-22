import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { describe, expect, it } from 'vitest';
import { buildDecks, startingDeck } from './decks';
import { simulate } from './simulate';
import type { RunConfig } from './types';

const config = (overrides: Partial<RunConfig> = {}): RunConfig => ({
    encounterId: 'skirmish', elite: false, seed: 3, skill: 0.7, decks: buildDecks({}), answers: 'first', maxSeconds: 40, tryEverything: false, trace: true, ...overrides,
});

// None of these say who should win, as that changes with the tuning. Each plays whole fights, so takes a few seconds, and longer on a busy computer.
describe('an encounter played by crew bots', { timeout: 60_000 }, () => {
    it('goes the same way every time with the same seed, and otherwise with another', () => {
        const first = simulate(config());

        expect(simulate(config())).toEqual(first);
        expect(simulate(config({ seed: 4 })).trace).not.toEqual(first.trace);
    });

    it('has every station doing something, without anything going wrong', () => {
        const { trace, cards, problems, damageDealt } = simulate(config());

        for (const role of crewRoleNames) {
            expect(trace.some(line => line.includes(`s ${role} [`) && !line.endsWith('REFUSED'))).toBe(true);
            expect(Object.values(cards).some(tally => tally.role === role && tally.played > 0)).toBe(true);
        }
        expect(damageDealt).toBeGreaterThan(0);
        expect(problems).toEqual({});
    });

    it('accounts for every card drawn', () => {
        const { cards } = simulate(config());

        for (const [type, tally] of Object.entries(cards)) {
            // One that comes straight back to the hand is played more often than it's drawn.
            expect(tally.played + tally.spent + tally.discarded + tally.taken + tally.held, type).toBeGreaterThanOrEqual(tally.drawn);
        }
    });

    it('counts every play, including of cards that come back to the hand after being played', () => {
        const { cards, trace } = simulate(config({ maxSeconds: 60 }));
        const played = trace.filter((line) => {
            const [, message] = /\] playCard (\{.*\})$/.exec(line) ?? [];
            const targetId = message && (JSON.parse(message) as { targetId: string }).targetId;
            return targetId !== undefined && !targetId.startsWith('charge:') && targetId !== 'repair' && targetId !== 'discard';
        });

        const tallies = Object.values(cards);
        expect(tallies.some(({ played: times, drawn }) => times > drawn)).toBe(true);
        expect(tallies.reduce((total, tally) => total + tally.played, 0)).toBe(played.length);
    });

    it('says how well it went, where the encounter grades that', () => {
        const { outcome, score } = simulate(config({ encounterId: 'lastShuttleOut', seed: 1, maxSeconds: 360 }));

        // However it goes, it's no more than it looks.
        expect(outcome === 'success' ? score > 0 && score <= 1 : score === 0).toBe(true);
    });

    it('is given up on when it takes too long', () => {
        expect(simulate(config({ maxSeconds: 5 }))).toMatchObject({ outcome: 'timeout', seconds: 5 });
    });

    it('reports an encounter that can\'t be started, rather than throwing', () => {
        const result = simulate(config({ encounterId: 'noSuchEncounter' as RunConfig['encounterId'] }));

        expect(result.outcome).toBe('crash');
        expect(Object.keys(result.problems)).toHaveLength(1);
    });

    it('has a slower crew when it\'s less skilled', () => {
        const actions = (skill: number) => simulate(config({ skill, maxSeconds: 25 })).trace.length;

        expect(actions(0)).toBeLessThan(actions(1));
    });

    // However a card is changed or renamed, the bots have to be able to think about it, and try it, without falling over.
    it.each(crewRoleNames)('copes with every card that %s could have', (role) => {
        const types = getShopCardTypes(role);
        const starting = startingDeck(role);

        for (let from = 0; from < types.length; from += 8) {
            const deck = [...types.slice(from, from + 8), ...starting.slice(0, 2)];
            const { problems, outcome } = simulate(config({ decks: { ...buildDecks({}), [role]: deck }, tryEverything: true, trace: false }));

            expect(problems, deck.join(', ')).toEqual({});
            expect(outcome).not.toBe('crash');
        }
    });
});
