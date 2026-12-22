import { ownEngineerClientRole, ownTacticalClientRole } from 'common-data/features/ships/types/CrewRole';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { feedNextReactorCards } from 'src/cards/reactorFeed';
import { GameState } from 'src/state/GameState';
import { PlayerShip } from 'src/state/PlayerShip';
import { setupGameRoom } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import type { CardState } from 'src/state/CardState';

const rooms = setupGameRoom();

describe('the cards that clients see', () => {
    it('stay in the order they\'re really in, with their traits, as cards are moved to the top of a deck and reactor cards are rerouted', async () => {
        const state = rooms.createState();
        const ship = new PlayerShip(state, playerShipSetup);
        state.add(ship);
        ship.startEncounter();

        // Each client is a viewscreen, so needs a crew of its own.
        const room = rooms.getRoom();
        Object.assign(room, { allowMultipleCrews: true });
        const server = rooms.getServer();
        const join = async (role: number) => {
            // The test server's typings only accept a plain Room, not a Room with a typed state.
            const client = await server.connectTo(room as unknown as Parameters<typeof server.connectTo>[0], { type: 'ship' });
            client.onMessage('*', () => {});
            room.clients.getById(client.sessionId)!.view!.add(ship, role);
            return () => (client.state as GameState).objects.get(ship.id) as PlayerShip;
        };
        const engineerView = await join(ownEngineerClientRole);
        const tacticalView = await join(ownTacticalClientRole);

        const describeCards = (cards: Iterable<CardState>) => [...cards].map(card => [card.id, card.type, ...card.extraTraits.keys()].join(' '));

        const expectClientsToMatch = async () => {
            ship.engineerState.mirrorSystemCards();
            room.broadcastPatch();

            await expect.poll(() => {
                const tiles = [...(engineerView()?.engineerState?.systems ?? [])];
                return {
                    tactical: describeCards(tacticalView()?.tacticalState?.deck ?? []),
                    engineersTactical: describeCards(tiles.find(tile => tile.system === 'tactical')?.deck ?? []),
                    engineersReactor: describeCards(tiles.find(tile => tile.system === 'reactor')?.deck ?? []),
                };
            }, { interval: 10 }).toEqual({
                tactical: describeCards(ship.tacticalState.deck),
                engineersTactical: describeCards(ship.tacticalState.deck),
                engineersReactor: describeCards(ship.reactorState.deck),
            });
        };
        await expectClientsToMatch();

        for (let i = 0; i < 6; i++) {
            expect(ship.tacticalState.moveToTopOfDeck(ship.tacticalState.deck[1 + (i % 3)].id)).toBe(true);
            feedNextReactorCards(ship, i % 2 ? 'split' : 'rerouted', i % 3 ? 'science' : 'helm', 4);
            await expectClientsToMatch();

            // Cards going from the top to the bottom, meanwhile.
            ship.reactorState.drawFromTop(1);
            ship.tacticalState.drawFromTop(1);
            ship.tacticalState.discard(1);
            await expectClientsToMatch();
        }
    });
});
