import { ownEngineerClientRole, ownScienceClientRole, ownShipClientRole, ownTacticalClientRole } from 'common-data/features/ships/types/CrewRole';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { setupGameRoom } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import { PlayerShip } from './PlayerShip';
import type { GameState } from './GameState';
import type { WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';

const rooms = setupGameRoom();

describe('a weak point', () => {
    it('is seen by the right screens of both ships as it forms, opens and closes', async () => {
        const state = rooms.createState();
        const target = new PlayerShip(state, playerShipSetup);
        const attacker = new PlayerShip(state, playerShipSetup);
        state.add(target);
        state.add(attacker);
        attacker.updateKnownObjects(state.currentTime);
        attacker.scienceState.subscribeToSystem(target, 'helm');

        // Each client is a viewscreen, so needs a crew of its own.
        const room = rooms.getRoom();
        Object.assign(room, { allowMultipleCrews: true });
        const server = rooms.getServer();
        const join = async (ship: PlayerShip, role: number) => {
            // The test server's typings only accept a plain Room, not a Room with a typed state.
            const client = await server.connectTo(room as unknown as Parameters<typeof server.connectTo>[0], { type: 'ship' });
            client.onMessage('*', () => {});
            room.clients.getById(client.sessionId)!.view!.add(ship, role);
            return () => (client.state as GameState).objects.get(ship.id) as PlayerShip | undefined;
        };
        const tactical = await join(attacker, ownTacticalClientRole);
        const science = await join(attacker, ownScienceClientRole);
        const viewscreen = await join(target, ownShipClientRole);
        const engineer = await join(target, ownEngineerClientRole);

        const summarise = (weakPoint: WeakPointInfo | null | undefined) => weakPoint ? `${weakPoint.isOpen ? 'open' : 'forming'} ${weakPoint.damageBonus} until ${weakPoint.progress?.endTime}` : 'none';
        const expectClientsToSee = async (shown: string, effects: string[]) => {
            room.broadcastPatch();
            await expect.poll(() => ({
                tactical: summarise([...tactical()?.tacticalState?.subTargetsByTarget.get(target.id)?.subTargets ?? []].find(({ id }) => id === 'helm:weakPoint')?.weakPoint),
                science: summarise(science()?.scienceState?.weakPoint),
                viewscreen: summarise(viewscreen()?.systemSummaries?.helm.weakPoint),
                side: viewscreen()?.systemSummaries?.helm.side,
                engineer: [...[...engineer()?.engineerState?.systems ?? []].find(({ system }) => system === 'helm')?.effects ?? []].map(({ type, level }) => `${type} ${level}`),
            }), { interval: 10 }).toEqual({ tactical: shown, science: shown, viewscreen: shown, side: 'stern', engineer: effects });
        };
        const waitUntil = (time: number) => {
            state.currentTime = time;
            target.engineerState.update(time);
        };
        await expectClientsToSee('none', []);

        for (let i = 0; i < 2; i++) {
            const start = state.currentTime;
            target.startWeakPoint('helm', 25);
            await expectClientsToSee(`forming 25 until ${start + 5_000}`, ['weakPointForming 25']);

            target.startWeakPoint('helm', 50);
            await expectClientsToSee(`forming 50 until ${start + 5_000}`, ['weakPointForming 50']);

            waitUntil(start + 5_000);
            await expectClientsToSee(`open 50 until ${start + 25_000}`, ['weakPoint 50']);

            waitUntil(start + 25_000);
            await expectClientsToSee('none', []);
        }
    });
});
