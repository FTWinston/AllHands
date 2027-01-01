import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { play, startEncounter } from 'src/encounterTestUtils';
import { setupGameRoom } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import { Encounter } from './Encounter';
import { registerEncounters } from './EncounterRegistry';
import type { PlayerShip } from 'src/state/PlayerShip';

const rooms = setupGameRoom();

/** An encounter with nobody else in it, so that nothing but the crew's own ship can make them draw. */
class QuietEncounter extends Encounter {
    protected populate(): void {}

    release() {
        this.releaseCards();
    }

    keepFeed() {
        return this.keepInHand('engineer', 'priorityFeed')[0];
    }
}

const definition = { name: 'Quiet', kind: 'combat', create: (state, node) => new QuietEncounter(state, node) } as const satisfies Omit<Parameters<typeof registerEncounters>[0][number], 'id'>;
registerEncounters([
    { ...definition, id: 'quiet' },
    { ...definition, id: 'quietHeld', holdsCards: true },
]);

const start = (encounterId: string, shipCount = 1) => startEncounter<QuietEncounter>(rooms, encounterId, { shipCount });
const getHands = (ship: PlayerShip) => crewRoleNames.map(role => [...ship.getCrewSystem(role).hand].map(card => card.type));
const getTimers = (ship: PlayerShip) => crewRoleNames.map(role => ship.getCrewSystem(role).cardGeneration);
const getCards = (ship: PlayerShip) => shipSystems.map(system => [...ship.getSystem(system).hand, ...ship.getSystem(system).deck].map(card => card.type).sort());

/** Every card that each crew member draws in this long, and when. */
function watchDraws(ship: PlayerShip, state: Parameters<typeof play>[0], durationMs: number) {
    const startTime = state.currentTime;
    const draws: string[] = [];
    for (const role of crewRoleNames) {
        ship.getCrewSystem(role).cardDrawn.addListener('test', card => draws.push(`${state.currentTime - startTime} ${role} ${card.type}`));
    }
    play(state, durationMs);
    for (const role of crewRoleNames) {
        ship.getCrewSystem(role).cardDrawn.removeListener('test');
    }
    return draws;
}

describe('an encounter that holds the crew\'s cards', () => {
    it('starts them with empty hands, shields up and every card in their decks, and nothing is drawn', () => {
        const { state, ship } = start('quietHeld');
        const cards = getCards(ship);
        const reactorDeck = ship.reactorState.deck.map(card => card.id);

        expect(getHands(ship)).toEqual([[], [], [], []]);
        expect(ship.hullState.shield).toBe(ship.hullState.maxShield);

        expect(watchDraws(ship, state, 60_000)).toEqual([]);

        // Which includes the Aux Power that the reactor gives the engineer.
        expect(getHands(ship)).toEqual([[], [], [], []]);
        expect(getTimers(ship)).toEqual([null, null, null, null]);
        expect([...ship.engineerState.systems].some(tile => tile.generating)).toBe(false);
        expect(ship.reactorState.deck.map(card => card.id)).toEqual(reactorDeck);
        expect(getCards(ship)).toEqual(cards);
    });

    it('doesn\'t show anyone a card on its way when the reactor\'s power or cards change', () => {
        const { ship } = start('quietHeld');

        ship.reactorState.adjustPowerLevel(1);
        ship.reactorState.adjustHealth(-3);

        expect(getTimers(ship)).toEqual([null, null, null, null]);
    });

    it('can still put cards in their hands, and one that has a system draw does nothing', () => {
        const { ship, encounter } = start('quietHeld');
        const feed = encounter.keepFeed();

        expect(ship.engineerState.playCard(feed.id, 'priorityFeed', 'system', 'helm')).not.toBeNull();

        expect([...ship.engineerState.hand]).toEqual([feed]);
        expect(ship.helmState.hand).toHaveLength(0);
    });

    it('releases them as though the encounter had only just started', () => {
        const usual = start('quiet');
        const usualHands = getHands(usual.ship);
        const usualTimers = getTimers(usual.ship).map(timer => timer!.endTime - usual.state.currentTime);
        expect(usualHands.every(hand => hand.length > 0)).toBe(true);
        const usualDraws = watchDraws(usual.ship, usual.state, 30_000);
        expect(usualDraws.length).toBeGreaterThan(4);

        // Loading one encounter after another is safe, and puts every card back where it was.
        usual.campaign.devLoadEncounter('quietHeld');
        const { state, ship } = usual;
        play(state, 25_300);
        (usual.campaign.activeEncounter as QuietEncounter).release();

        expect(getHands(ship)).toEqual(usualHands);
        expect(getTimers(ship).map(timer => timer!.endTime - state.currentTime)).toEqual(usualTimers);
        expect(watchDraws(ship, state, 30_000)).toEqual(usualDraws);
    });

    it('releases every ship\'s, and only the once', () => {
        const { ships, encounter } = start('quietHeld', 2);
        encounter.release();
        const hands = ships.map(getHands);
        expect(hands.flat().every(hand => hand.length > 0)).toBe(true);

        encounter.release();
        expect(ships.map(getHands)).toEqual(hands);
    });

    it('doesn\'t hold them in the next encounter', () => {
        const { state, campaign, ship } = start('quietHeld');

        campaign.devLoadEncounter('quiet');

        expect(ship.isHoldingCards).toBe(false);
        expect(getHands(ship).every(hand => hand.length > 0)).toBe(true);
        expect(watchDraws(ship, state, 30_000)).not.toEqual([]);
    });
});
