import { ownScienceClientRole, ownTacticalClientRole } from 'common-data/features/ships/types/CrewRole';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { AiShip } from 'src/state/AiShip';
import { setupGameRoom, shipSetup, startCampaign } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import type { GameState } from 'src/state/GameState';
import type { PlayerShip } from 'src/state/PlayerShip';

const rooms = setupGameRoom();

function createScene() {
    const state = rooms.createState();
    const { ships: [ship] } = startCampaign(state);
    state.factionRegistry.setEncounterFactions([{ id: 'raiders', relations: { [state.playerFaction!]: RelationshipType.Hostile } }]);

    const addRaider = (x: number) => {
        const raider = new AiShip(state, { ...shipSetup('raiders', x, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(raider);
        raider.updateKnownObjects(state.currentTime);
        return raider;
    };

    const update = () => {
        ship.updateKnownObjects(state.currentTime);
        ship.tick(0, state.currentTime);
        return Object.fromEntries(ship.locksAgainst);
    };

    return { state, ship, addRaider, update };
}

/** Connect a phone that's sent what the given role sees of the ship. */
async function connect(ship: PlayerShip, role: number) {
    const room = rooms.getRoom();
    const server = rooms.getServer();
    // The test server's typings only accept a plain Room, not a Room with a typed state.
    const client = await server.connectTo(room as unknown as Parameters<typeof server.connectTo>[0], { type: 'ship' });
    client.onMessage('*', () => {});
    room.clients.getById(client.sessionId)!.view!.add(ship, role);
    return () => (client.state as GameState).objects.get(ship.id) as PlayerShip | undefined;
}

describe('Lock held against the crew\'s ship', () => {
    it('is listed for each ship that has any, at its level, until it\'s lost', () => {
        const { ship, addRaider, update } = createScene();
        const first = addRaider(5);
        const second = addRaider(-5);
        expect(update()).toEqual({});

        first.tacticalState.addLock(ship, 1);
        second.tacticalState.addLock(ship, 3);
        expect(update()).toEqual({ [first.id]: 1, [second.id]: 3 });

        first.tacticalState.addLock(ship, 1);
        // As Juke does.
        second.tacticalState.loseAimOn(ship.id);
        expect(update()).toEqual({ [first.id]: 2 });
    });

    it('leaves out Lock on another ship, and Lock held by a ship that isn\'t known of', () => {
        const { ship, addRaider, update } = createScene();
        const first = addRaider(5);
        const second = addRaider(-5);
        first.tacticalState.addLock(second, 2);
        expect(update()).toEqual({});

        first.tacticalState.addLock(ship, 2);
        expect(update()).toEqual({ [first.id]: 2 });
        for (const frame of first.motion) {
            frame.x = 5000;
        }
        expect(update()).toEqual({});
    });

    it('is forgotten once the ship that holds it is destroyed, or the encounter is over', () => {
        const { ship, addRaider, update } = createScene();
        const first = addRaider(5);
        const second = addRaider(-5);
        first.tacticalState.addLock(ship, 2);
        second.tacticalState.addLock(ship, 2);
        update();

        first.destroy();
        expect(update()).toEqual({ [second.id]: 2 });

        ship.cleanupAfterEncounter();
        expect(ship.locksAgainst.size).toBe(0);
    });

    it('is sent to tactical', async () => {
        const { ship, addRaider, update } = createScene();
        const raider = addRaider(5);
        const tactical = await connect(ship, ownTacticalClientRole);

        for (const levels of [1, 1]) {
            raider.tacticalState.addLock(ship, levels);
            update();
            rooms.getRoom().broadcastPatch();
            await expect.poll(() => tactical()?.locksAgainst.get(raider.id), { interval: 10 }).toBe(raider.tacticalState.lockLevel);
        }
    });
});

describe('a scan of a ship\'s tactical system', () => {
    it('shows science what it\'s aiming at, as that changes, but not the Lock it holds', async () => {
        const { state, ship, addRaider, update } = createScene();
        const raider = addRaider(5);
        const other = addRaider(8);
        raider.updateKnownObjects(state.currentTime);
        raider.tacticalState.selectTarget(ship.id);
        raider.tacticalState.addLock(ship, 2);
        expect(update()).toEqual({ [raider.id]: 2 });
        ship.scienceState.subscribeToSystem(raider, 'tactical');

        const science = await connect(ship, ownScienceClientRole);
        const expectAimedAt = async (id: string) => {
            rooms.getRoom().broadcastPatch();
            await expect.poll(() => science()?.scienceState.scannedTactical?.aimedAtId, { interval: 10 }).toBe(id);
        };

        await expectAimedAt(ship.id);
        expect(science()?.locksAgainst?.size ?? 0).toBe(0);
        raider.tacticalState.selectTarget(other.id);
        await expectAimedAt(other.id);
        raider.tacticalState.selectTarget('');
        await expectAimedAt('');
    });
});
