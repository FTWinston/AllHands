import { ownScienceClientRole } from 'common-data/features/ships/types/CrewRole';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { AiShip } from 'src/state/AiShip';
import { GameState } from 'src/state/GameState';
import { PlayerShip } from 'src/state/PlayerShip';
import { shipSetup, setupGameRoom } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import type { SystemEffect } from '../engineer/SystemEffect';

const rooms = setupGameRoom();

const describeEffects = (effects: Iterable<SystemEffect> | undefined) => [...effects ?? []].map(({ type, level, progress }) => [type, level, progress?.startTime, progress?.endTime].join(' '));

describe('the effects that science\'s phone sees on a scanned ship', () => {
    it.each(['helm', 'engineer'] as const)('match the ship\'s own as they come, change and go, when scanning its %s', async (scanned) => {
        const state = rooms.createState();
        const ship = new PlayerShip(state, playerShipSetup);
        state.add(ship);
        const target = new AiShip(state, { ...shipSetup('raiders', 5, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(target);
        ship.startEncounter();

        const room = rooms.getRoom();
        const server = rooms.getServer();
        // The test server's typings only accept a plain Room, not a Room with a typed state.
        const client = await server.connectTo(room as unknown as Parameters<typeof server.connectTo>[0], { type: 'ship' });
        client.onMessage('*', () => {});
        room.clients.getById(client.sessionId)!.view!.add(ship, ownScienceClientRole);
        const science = () => ((client.state as GameState).objects.get(ship.id) as PlayerShip | undefined)?.scienceState;

        const { systems } = target.engineerState;
        const helm = target.engineerState.getTile('helm');
        const expectClientToMatch = async () => {
            room.broadcastPatch();
            await expect.poll(() => scanned === 'helm'
                ? [describeEffects(science()?.scannedHelm?.effects)]
                : [...science()?.scannedEngineer?.engineerTiles ?? []].map(tile => describeEffects(tile.effects)), { interval: 10 }
            ).toEqual(scanned === 'helm' ? [describeEffects(helm.effects)] : systems.map(tile => describeEffects(tile.effects)));
        };

        helm.addEffect('hacked');
        ship.scienceState.subscribeToSystem(target, scanned);
        await expectClientToMatch();

        for (const tile of systems) {
            tile.adjustEffectLevel('tetryonSaturation', 10);
        }
        await expectClientToMatch();

        state.currentTime += 1_000;
        helm.adjustEffectLevel('tetryonSaturation', 10);
        helm.addEffect('hacked');
        helm.addEffect('auxPower');
        await expectClientToMatch();

        helm.removeEffect('hacked', 'early');
        await expectClientToMatch();
        helm.addEffect('hacked');
        await expectClientToMatch();

        for (const tile of systems) {
            tile.clearEffects();
        }
        await expectClientToMatch();
    });
});
