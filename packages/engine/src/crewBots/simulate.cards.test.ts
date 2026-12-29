import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { describe, expect, it } from 'vitest';
import { buildDecks, startingDeck } from './decks';
import { simulate } from './simulate';
import { testConfig } from './testConfig';

describe('crew bots', { timeout: 60_000 }, () => {
    // However a card is changed or renamed, the bots have to be able to think about it, and try it, without falling over.
    it.each(crewRoleNames)('copes with every card that %s could have', (role) => {
        const types = getShopCardTypes(role);
        const starting = startingDeck(role);

        for (let from = 0; from < types.length; from += 8) {
            const deck = [...types.slice(from, from + 8), ...starting.slice(0, 2)];
            const { problems, outcome } = simulate(testConfig({ decks: { ...buildDecks({}), [role]: deck }, tryEverything: true, trace: false }));

            expect(problems, deck.join(', ')).toEqual({});
            expect(outcome).not.toBe('crash');
        }
    });
});
