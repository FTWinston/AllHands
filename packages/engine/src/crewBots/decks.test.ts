import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { defaultMaxDeckSize } from 'common-data/features/ships/utils/antimatter';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { getCardSynergy } from 'src/cards/cardSynergies';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { describe, expect, it } from 'vitest';
import { buildDeck, buildDecks } from './decks';

describe('the decks bots play', () => {
    it('are the starting ones unless told otherwise', () => {
        const decks = buildDecks({});
        for (const role of crewRoleNames) {
            expect(decks[role]).toEqual(playerShipSetup[role].cards);
        }
    });

    it('can be of a style, taken from what the cards say of themselves', () => {
        const deck = buildDeck('tactical', 'tag:lock');

        const ofTheStyle = deck.filter((type) => {
            const { provides, wants } = getCardSynergy(type);
            return provides.includes('lock') || wants.includes('lock');
        });
        expect(ofTheStyle.length).toBeGreaterThan(0);
        expect(deck.length).toBeGreaterThanOrEqual(playerShipSetup.tactical.cards.length);
        expect(deck.every(type => getCardDefinition(type).system === 'tactical')).toBe(true);
        // Whatever the style, there has to be something to shoot with.
        expect(deck.some(type => getCardDefinition(type).targetType === 'weapon-slot')).toBe(true);
    });

    it('are no bigger than the game allows, as a bigger one would make for a sturdier station too', () => {
        for (const [role, tag] of [['helm', 'momentum'], ['tactical', 'weaponCharge']] as const) {
            expect(buildDeck(role, `tag:${tag}`).length).toBeLessThanOrEqual(defaultMaxDeckSize);
        }
    });

    it('can be given card by card', () => {
        const [first, second] = playerShipSetup.helm.cards;
        expect(buildDeck('helm', `cards:${second},${first},${first}`)).toEqual([second, first, first]);
    });

    it('are turned down if they make no sense', () => {
        const [scan] = playerShipSetup.science.cards;
        expect(() => buildDeck('helm', `cards:${scan}`)).toThrow('Not a helm card');
        expect(() => buildDeck('helm', 'cards:noSuchCard')).toThrow('Not a helm card');
        expect(() => buildDeck('helm', 'tag:noSuchTag')).toThrow('noSuchTag');
        expect(() => buildDeck('helm', 'nonsense')).toThrow('Unknown deck');
    });
});
