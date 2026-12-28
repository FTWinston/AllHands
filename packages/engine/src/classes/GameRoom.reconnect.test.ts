import { ownEngineerClientRole, ownHelmClientRole, ownScienceClientRole, ownTacticalClientRole } from 'common-data/features/ships/types/CrewRole';
import { joinRefusalCodes } from 'common-data/types/JoinRefusal';
import { roomIdentifier } from 'common-data/utils/constants';
import { AiShip } from 'src/state/AiShip';
import { CardState } from 'src/state/CardState';
import { PromptState } from 'src/state/PromptState';
import { settle, setupGameRoom, shipSetup } from 'src/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { GameRoom, startCountdownDuration } from './GameRoom';
import type { ColyseusTestServer } from '@colyseus/testing';
import type { GameState } from 'src/state/GameState';

const rooms = setupGameRoom();

type TestClient = Awaited<ReturnType<ColyseusTestServer['connectTo']>>;
type RoleName = 'helm' | 'tactical' | 'science' | 'engineer';

const roleIds: Record<RoleName, number> = {
    helm: ownHelmClientRole,
    tactical: ownTacticalClientRole,
    science: ownScienceClientRole,
    engineer: ownEngineerClientRole,
};

const roles = Object.keys(roleIds) as RoleName[];

async function connect(room: GameRoom, options: object): Promise<TestClient> {
    // The test server's typings only accept a plain Room, not a Room with a typed state.
    const client = await rooms.getServer().connectTo(room as unknown as Parameters<ColyseusTestServer['connectTo']>[0], options);
    client.onMessage('*', () => {});
    await settle();
    return client;
}

async function send(room: GameRoom, client: TestClient, type: string, payload?: unknown) {
    const delivered = room.waitForNextMessage();
    client.send(type, payload);
    await delivered;
    await settle();
}

/** Disconnects a client, as closing its tab or losing its connection does. */
async function leave(client: TestClient) {
    await client.leave();
    await settle();
}

/** Waits for the client's copy of the state to catch up, and returns it as plain data. */
async function stateSeenBy(room: GameRoom, client: TestClient) {
    await room.waitForNextPatch();
    await settle();
    return (client.state as unknown as GameState).toJSON() as unknown as Record<string, unknown>;
}

async function setup(start = true) {
    const room = rooms.getRoom();
    const shipClient = await connect(room, { type: 'ship' });
    const [crewId] = [...room.state.crews.keys()];

    const clients = {} as Record<RoleName, TestClient>;
    for (const role of roles) {
        clients[role] = await connect(room, { type: 'crew', crewId });
        await send(room, clients[role], 'role', roleIds[role]);
    }

    if (start) {
        room.tickStartCountdown(startCountdownDuration);
    }

    const crew = room.state.crews.get(crewId)!;
    return { room, crew, crewId, shipClient, clients };
}

/** Joins a crew member's client again, as it does by itself after losing its connection or being reloaded. */
const rejoin = (room: GameRoom, crewId: string, previous: TestClient) =>
    connect(room, { type: 'crew', crewId, rejoinToken: previous.reconnectionToken });

/** Joins a client that wasn't connected before, and claims a role with it. */
async function takeOver(room: GameRoom, crewId: string, role: RoleName) {
    const client = await connect(room, { type: 'crew', crewId });
    await send(room, client, 'role', roleIds[role]);
    return client;
}

/** Each client has its own ID in the state, which is expected to differ after rejoining. */
function withoutClientIds(state: Record<string, unknown>) {
    return JSON.parse(JSON.stringify(state, (key, value) => key.endsWith('ClientId') || key === 'crewClientIds' ? undefined : value));
}

describe('GameRoom rejoining mid-game', () => {
    it.each(roles)('gives the %s player their station back, with everything it had', async (role) => {
        const { room, crew, crewId, clients } = await setup();
        const before = withoutClientIds(await stateSeenBy(room, clients[role]));

        await leave(clients[role]);
        expect(crew[`${role}ClientId`]).toBe('');

        const client = await rejoin(room, crewId, clients[role]);

        expect(crew[`${role}ClientId`]).toBe(client.sessionId);
        expect(withoutClientIds(await stateSeenBy(room, client))).toEqual(before);
    });

    it('lets someone else take over an empty station, with everything it had', async () => {
        const { room, crew, crewId, clients } = await setup();
        const before = withoutClientIds(await stateSeenBy(room, clients.tactical));
        await leave(clients.tactical);

        const client = await takeOver(room, crewId, 'tactical');

        expect(crew.tacticalClientId).toBe(client.sessionId);
        expect(withoutClientIds(await stateSeenBy(room, client))).toEqual(before);
    });

    it("gives a player their station back straight away, if the server hasn't noticed they'd gone", async () => {
        const { room, crew, crewId, clients } = await setup();

        const client = await rejoin(room, crewId, clients.helm);

        expect(crew.helmClientId).toBe(client.sessionId);
        expect([...crew.crewClientIds]).not.toContain(clients.helm.sessionId);
        expect(room.clients.getById(clients.helm.sessionId)).toBeUndefined();
    });

    it.each([
        ['noticed', true],
        ["hasn't noticed", false],
    ])("gives a player their station back if they lost their connection again before hearing they'd rejoined, and the server %s", async (_description, noticed) => {
        const { room, crew, crewId, clients } = await setup();
        await leave(clients.helm);
        const unheard = await rejoin(room, crewId, clients.helm);
        if (noticed) {
            await leave(unheard);
        }

        const client = await rejoin(room, crewId, clients.helm);
        expect(crew.helmClientId).toBe(client.sessionId);
    });

    it("doesn't let a token be used again by anything else, such as a copy of the tab, once a player is back", async () => {
        const { room, crew, crewId, clients } = await setup();
        const client = await rejoin(room, crewId, clients.helm);
        await send(room, client, 'ping', { clientSendTime: 0 });

        await rejoin(room, crewId, clients.helm);

        expect(crew.helmClientId).toBe(client.sessionId);
    });

    it("doesn't give a station back once someone else has taken it over, even if they've since left", async () => {
        const { room, crew, crewId, clients } = await setup();
        await leave(clients.helm);
        const newPlayer = await takeOver(room, crewId, 'helm');

        await rejoin(room, crewId, clients.helm);
        expect(crew.helmClientId).toBe(newPlayer.sessionId);

        await leave(newPlayer);
        await rejoin(room, crewId, clients.helm);
        expect(crew.helmClientId).toBe('');

        const returned = await rejoin(room, crewId, newPlayer);
        expect(crew.helmClientId).toBe(returned.sessionId);
    });

    it("doesn't let people without a station keep out a player who drops", async () => {
        const { room, crew, crewId, clients } = await setup();
        await connect(room, { type: 'crew', crewId });
        await leave(clients.science);
        await connect(room, { type: 'crew', crewId });

        const client = await rejoin(room, crewId, clients.science);

        expect(crew.scienceClientId).toBe(client.sessionId);
    });

    it('takes commands from a player who has rejoined', async () => {
        const { room, crew, crewId, clients } = await setup();
        await leave(clients.helm);
        const client = await rejoin(room, crewId, clients.helm);
        const cancelManeuver = vi.spyOn(crew.ship!.helmState, 'cancelActiveManeuver');

        await send(room, client, 'cancelManeuver');

        expect(cancelManeuver).toHaveBeenCalledTimes(1);
    });

    it('carries on while a station is empty', async () => {
        const { room, clients } = await setup();
        await leave(clients.helm);

        const time = room.state.currentTime;
        room.update(1000);

        expect(room.state.gameStatus).toBe('active');
        expect(room.state.currentTime).toBeGreaterThan(time);
    });

    it('sends changes to a player who has rejoined', async () => {
        const { room, crew, crewId, clients } = await setup();
        await leave(clients.science);
        const client = await rejoin(room, crewId, clients.science);

        crew.ship!.antimatter += 7;

        const state = await stateSeenBy(room, client) as { objects: Record<string, { antimatter?: number }> };
        expect(state.objects[crew.shipId!].antimatter).toBe(crew.ship!.antimatter);
    });

    it("doesn't show anyone what's out of sensor range, on resuming or rejoining", async () => {
        const { room, crew, crewId, shipClient, clients } = await setup();
        const ship = crew.ship!;
        const { x, y } = ship.getPosition(room.state.currentTime);
        const addShip = (distance: number) => {
            const other = new AiShip(room.state, { ...shipSetup(undefined, x + distance, y), goal: { type: 'search-and-destroy' }, skill: 1 });
            room.state.add(other);
            return other.id;
        };
        const near = addShip(20);
        const far = addShip(500);
        ship.updateKnownObjects(room.state.currentTime);

        await send(room, shipClient, 'pause');
        await send(room, shipClient, 'resume');
        await leave(clients.helm);
        const helm = await rejoin(room, crewId, clients.helm);

        for (const client of [shipClient, helm, clients.tactical, clients.science]) {
            const { objects } = await stateSeenBy(room, client) as { objects: Record<string, unknown> };
            expect(Object.keys(objects)).toEqual(expect.arrayContaining([ship.id, near]));
            expect(Object.keys(objects)).not.toContain(far);
        }
    });

    it("doesn't let anyone take a station from a connected player, or give up their own", async () => {
        const { room, crew, crewId, clients } = await setup();
        await leave(clients.helm);
        const spare = await connect(room, { type: 'crew', crewId });

        await send(room, spare, 'role', roleIds.tactical);
        expect(crew.tacticalClientId).toBe(clients.tactical.sessionId);

        await send(room, clients.tactical, 'role', roleIds.helm);
        await send(room, clients.tactical, 'role', '');
        expect(crew.tacticalClientId).toBe(clients.tactical.sessionId);
        expect(crew.helmClientId).toBe('');
    });

    it("doesn't let the viewscreen claim a station", async () => {
        const { room, crew, shipClient, clients } = await setup();
        await leave(clients.helm);

        await send(room, shipClient, 'role', roleIds.helm);

        expect(crew.helmClientId).toBe('');
    });

    it('lets a station be claimed while paused', async () => {
        const { room, crew, crewId, clients } = await setup();
        await send(room, clients.tactical, 'pause');
        await leave(clients.engineer);

        const client = await takeOver(room, crewId, 'engineer');
        expect(crew.engineerClientId).toBe(client.sessionId);

        await send(room, client, 'resume');
        const state = await stateSeenBy(room, client) as { objects: Record<string, unknown> };
        expect(state.objects[crew.shipId!]).toBeDefined();
    });

    it('shows what is being asked over comms to whoever takes over tactical', async () => {
        const { room, crew, crewId, clients } = await setup();
        room.state.prompt = new PromptState('Caller', 'Well?', [{ id: 'yes', label: 'Yes' }], room.state.currentTime, room.state.currentTime + 60_000);
        await room.waitForNextPatch();
        await leave(clients.tactical);

        const client = await takeOver(room, crewId, 'tactical');

        const state = await stateSeenBy(room, client) as { objects: Record<string, { comms?: { prompt?: { text: string } } }> };
        expect(state.objects[crew.shipId!].comms?.prompt?.text).toBe('Well?');
    });

    it('stops hiding the salvage if the player hiding it drops', async () => {
        const { crew, clients } = await setup();
        const ship = crew.ship!;
        const hideSalvage = vi.spyOn(ship, 'hideSalvage');

        await leave(clients.helm);

        expect(hideSalvage).toHaveBeenCalledExactlyOnceWith('helm', false);
    });

    it('keeps the game when every client has dropped', async () => {
        const { room, crew, crewId, shipClient, clients } = await setup();

        await leave(shipClient);
        for (const role of roles) {
            await leave(clients[role]);
        }

        expect(room.state.crews.get(crewId)).toBe(crew);
        expect(room.autoDispose).toBe(false);

        // It's paused, rather than being lost while there's nobody to play it.
        const time = room.state.currentTime;
        room.update(1000);
        expect(room.state.currentTime).toBe(time);

        const client = await rejoin(room, crewId, clients.helm);
        expect(crew.helmClientId).toBe(client.sessionId);
        expect(room.state.gameStatus).toBe('paused');

        await send(room, client, 'resume');
        expect(room.state.gameStatus).toBe('active');
        const state = await stateSeenBy(room, client) as { objects: Record<string, unknown> };
        expect(state.objects[crew.shipId!]).toBeDefined();
    });

    it("isn't paused by the only player left rejoining before the server notices they'd gone", async () => {
        const { room, crewId, shipClient, clients } = await setup();
        await leave(shipClient);
        for (const role of roles.filter(role => role !== 'helm')) {
            await leave(clients[role]);
        }

        await rejoin(room, crewId, clients.helm);

        expect(room.state.gameStatus).toBe('active');
    });
});

describe('GameRoom rejoining around a maneuver', () => {
    /** Starts a game with a card in helm's hand that comes back to it after each time it's flown. */
    async function setupManeuver() {
        const game = await setup();
        const ship = game.crew.ship!;
        const { helmState } = ship;
        const card = new CardState(ship.getCardId(), 'slowAndSteady');
        helmState.adjustPowerLevel(5);
        helmState.addCardToHand(card);
        await game.room.waitForNextPatch();

        return {
            ...game,
            fly() {
                helmState.playCard(card.id, card.type, 'location', '3,0,0');
                expect(helmState.activeManeuver?.card).toBe(card);
            },
            stop() {
                helmState.cancelActiveManeuver();
                helmState.update(game.room.state.currentTime);
                expect([...helmState.hand]).toContain(card);
            },
        };
    }

    it("doesn't send helm's card to a viewscreen that joins after helm dropped while flying it", async () => {
        const { room, crewId, shipClient, clients, fly, stop } = await setupManeuver();
        const logged = vi.spyOn(console, 'error');
        fly();
        await room.waitForNextPatch();

        // What a client could see is only forgotten once its view is garbage collected, which is when the next to join can be given the same ID for theirs.
        const { view } = room.clients.getById(clients.helm.sessionId)!;
        await leave(clients.helm);
        view!.dispose();
        const viewscreen = await connect(room, { type: 'ship', crewId, rejoinToken: shipClient.reconnectionToken });

        stop();
        await stateSeenBy(room, viewscreen);

        // The client logs being sent something it hasn't been told of.
        expect(logged).not.toHaveBeenCalled();
    });

    it('carries on if helm rejoins just as a maneuver ends and its card is played again', async () => {
        const { room, crewId, clients, fly, stop } = await setupManeuver();

        // All before the next patch is sent.
        room.setPatchRate(null);
        fly();
        stop();
        fly();
        await rejoin(room, crewId, clients.helm);

        expect(() => room.broadcastPatch()).not.toThrow();
    });
});

describe('GameRoom viewscreen rejoining', () => {
    it.each([
        ['with the crew ID it had', true],
        ['without a crew ID, in a single-crew game', false],
    ])('gets the game back, %s', async (_description, withCrewId) => {
        const { room, crew, crewId, shipClient } = await setup();
        const before = withoutClientIds(await stateSeenBy(room, shipClient));
        await leave(shipClient);

        // Joined as a real client is, to hear the messages sent while joining.
        const rejoined = await rooms.getServer().sdk.joinById(room.roomId, { type: 'ship', crewId: withCrewId ? crewId : undefined });
        const shipIds: string[] = [];
        rejoined.onMessage('*', (type, message: { shipId: string }) => {
            if (type === 'ship') {
                shipIds.push(message.shipId);
            }
        });
        await settle();

        expect(room.state.crews.get(crewId)).toBe(crew);
        expect(crew.shipClientId).toBe(rejoined.sessionId);
        expect(shipIds).toEqual([crew.shipId]);
        expect(withoutClientIds(await stateSeenBy(room, rejoined))).toEqual(before);
    });

    it("replaces its last connection, if the server hasn't noticed that's gone", async () => {
        const { room, crew, crewId, shipClient } = await setup();

        const rejoined = await connect(room, { type: 'ship', crewId, rejoinToken: shipClient.reconnectionToken });

        expect(room.state.crews.get(crewId)).toBe(crew);
        expect(crew.shipClientId).toBe(rejoined.sessionId);
    });

    it('is turned away while another viewscreen is still connected, rather than taking its place', async () => {
        const { room, crew, crewId, shipClient } = await setup();

        await expect(connect(room, { type: 'ship', crewId })).rejects.toThrow();
        await expect(connect(room, { type: 'ship' })).rejects.toThrow();

        expect(room.state.crews.get(crewId)).toBe(crew);
        expect(crew.shipClientId).toBe(shipClient.sessionId);
    });
});

describe('GameRoom rejoining the lobby', () => {
    it('frees the role of a player who leaves, for them to choose again', async () => {
        const { room, crew, crewId, clients } = await setup(false);

        await leave(clients.helm);
        expect(crew.helmClientId).toBe('');
        expect(room.state.startCountdown).toBe(0);

        const client = await rejoin(room, crewId, clients.helm);
        expect(crew.helmClientId).toBe('');

        await send(room, client, 'role', roleIds.helm);
        expect(room.state.startCountdown).toBe(startCountdownDuration / 1000);
        expect(room.autoDispose).toBe(true);
    });

    it('says why it turns someone away', async () => {
        const { room, crewId } = await setup(false);

        await expect(connect(room, { type: 'crew', crewId })).rejects.toMatchObject({ code: joinRefusalCodes.crewFull });
        await expect(connect(room, { type: 'crew', crewId: 'nonsense' })).rejects.toMatchObject({ code: joinRefusalCodes.noSuchCrew });
    });

    it('counts down just once if a role is released and claimed again while fading out', async () => {
        const { room, clients } = await setup(false);
        room.state.sceneChangeDelay = 100;
        room.tickStartCountdown(startCountdownDuration);
        expect(room.state.sceneChange).toBe('start');

        await send(room, clients.helm, 'role', '');
        await send(room, clients.helm, 'role', roleIds.helm);
        await new Promise(resolve => setTimeout(resolve, 100));
        room.clock.tick();

        expect(room.state.gameStatus).toBe('active');
        expect(room.state.startCountdown).toBe(0);
        room.state.sceneChangeDelay = 0;
        room.tickStartCountdown(startCountdownDuration);
        expect(room.state.gameStatus).toBe('active');
        expect(room.state.sceneChange).toBeNull();
    });
});

describe('GameRoom starting a new game', () => {
    it('closes a finished game when a viewscreen asks, so that everyone rejoins in the lobby of a new one', async () => {
        const { room, crewId, shipClient, clients } = await setup();
        room.state.gameStatus = 'ended';
        const left = vi.fn();
        shipClient.onLeave(left);
        clients.helm.onLeave(left);

        await send(room, shipClient, 'newGame');
        expect(left).toHaveBeenCalledTimes(2);

        const { sdk } = rooms.getServer();
        const viewscreen = await sdk.joinOrCreate(roomIdentifier, { type: 'ship', crewId, rejoinToken: shipClient.reconnectionToken });
        viewscreen.onMessage('*', () => {});
        const player = await sdk.join(roomIdentifier, { type: 'crew', crewId, rejoinToken: clients.helm.reconnectionToken });
        player.onMessage('*', () => {});
        await settle();

        expect(viewscreen.roomId).not.toBe(room.roomId);
        expect(player.roomId).toBe(viewscreen.roomId);
        expect((viewscreen.state as unknown as GameState).gameStatus).toBe('setup');
    });

    it("starts the new lobby with the crew's last ship and difficulty, but nobody's role", async () => {
        const { room, crewId, shipClient, clients } = await setup();
        room.state.gameStatus = 'ended';
        await send(room, shipClient, 'newGame');

        const { sdk } = rooms.getServer();
        const viewscreen = await sdk.joinOrCreate(roomIdentifier, { type: 'ship', crewId, shipType: 'standard', difficulty: 'easy' });
        viewscreen.onMessage('*', () => {});
        const player = await sdk.join(roomIdentifier, { type: 'crew', crewId, rejoinToken: clients.helm.reconnectionToken });
        player.onMessage('*', () => {});
        await settle();

        const state = viewscreen.state as unknown as GameState;
        expect(state.difficulty).toBe('easy');
        expect(state.runDifficulty).toBe('easy');
        const crew = state.crews.get(crewId)!;
        expect(crew.shipType).toBe('standard');
        expect(crew.helmClientId).toBe('');
    });

    it('ignores choices that there are no such things as', async () => {
        const { room, crewId, shipClient } = await setup();
        room.state.gameStatus = 'ended';
        await send(room, shipClient, 'newGame');

        const viewscreen = await rooms.getServer().sdk.joinOrCreate(roomIdentifier, { type: 'ship', crewId, shipType: 'toString', difficulty: 11 });
        viewscreen.onMessage('*', () => {});
        await settle();

        const state = viewscreen.state as unknown as GameState;
        expect(state.difficulty).toBe('normal');
        expect(state.crews.get(crewId)?.shipType).toBe('standard');
    });

    it('leaves a finished multi-crew game open, as its crews might not all be done with it', async () => {
        const { room, shipClient } = await setup();
        Object.assign(room, { allowMultipleCrews: true });
        room.state.gameStatus = 'ended';

        await send(room, shipClient, 'newGame');

        expect(room.clients).toHaveLength(5);
    });

    it('ignores crew members, and a game that is still being played', async () => {
        const { room, shipClient, clients } = await setup();
        await send(room, shipClient, 'newGame');
        expect(room.clients).toHaveLength(5);

        room.state.gameStatus = 'ended';
        await send(room, clients.helm, 'newGame');
        expect(room.clients).toHaveLength(5);
    });
});

describe('GameRoom rejoining a multi-crew game', () => {
    /** Two crews, each with a viewscreen, and a full set of players if the game is to start. */
    async function setupCrews(start: boolean) {
        const room = rooms.getRoom();
        Object.assign(room, { allowMultipleCrews: true });

        const viewscreens = [await connect(room, { type: 'ship' }), await connect(room, { type: 'ship' })];
        const crewIds = [...room.state.crews.keys()];
        if (start) {
            for (const crewId of crewIds) {
                for (const role of roles) {
                    await takeOver(room, crewId, role);
                }
            }
            room.tickStartCountdown(startCountdownDuration);
            expect(room.state.gameStatus).toBe('active');
        }

        return { room, viewscreens, crewIds };
    }

    it.each([
        ['noticed', true],
        ["hasn't noticed", false],
    ])('gives a reloaded viewscreen its own crew back, though it no longer knows which it was, when the server %s it left', async (_description, noticed) => {
        const { room, viewscreens, crewIds } = await setupCrews(true);
        if (noticed) {
            await leave(viewscreens[0]);
            await leave(viewscreens[1]);
        }

        const returned = await connect(room, { type: 'ship', rejoinToken: viewscreens[1].reconnectionToken });

        expect(room.state.crews.get(crewIds[1])!.shipClientId).toBe(returned.sessionId);
        await expect(connect(room, { type: 'ship' })).rejects.toThrow();
    });

    it('gives a crew that all dropped out of the lobby the same ID again, which its players still have', async () => {
        const { room, viewscreens: [viewscreen], crewIds: [crewId] } = await setupCrews(false);
        const player = await connect(room, { type: 'crew', crewId });

        await leave(viewscreen);
        await leave(player);
        expect(room.state.crews.has(crewId)).toBe(false);

        await connect(room, { type: 'ship', crewId, rejoinToken: viewscreen.reconnectionToken });
        await rejoin(room, crewId, player);

        expect([...room.state.crews.get(crewId)!.crewClientIds]).toHaveLength(1);
    });

    it("doesn't let a viewscreen make up its own ID", async () => {
        const { room } = await setupCrews(false);

        await connect(room, { type: 'ship', crewId: 'made up' });

        expect([...room.state.crews.keys()]).toHaveLength(3);
        expect(room.state.crews.has('made up')).toBe(false);
    });

    it("doesn't wait for a crew that left the lobby before anyone joined it", async () => {
        const { room, viewscreens, crewIds } = await setupCrews(false);
        for (const role of roles) {
            await takeOver(room, crewIds[0], role);
        }
        expect(room.state.startCountdown).toBe(0);

        await leave(viewscreens[1]);

        expect([...room.state.crews.keys()]).toEqual([crewIds[0]]);
        expect(room.state.startCountdown).toBeGreaterThan(0);
    });
});

describe('GameRoom faults', () => {
    /** Runs the room's clock and ticks as a real game does, as they're otherwise left to the tests. */
    const runForReal = (room: GameRoom) => room.setTimestep(deltaTime => room.update(deltaTime), 5);

    /** Waits until the game has moved on by a few ticks. */
    async function expectToCarryOn(room: GameRoom) {
        const time = room.state.currentTime;
        await vi.waitFor(() => expect(room.state.currentTime).toBeGreaterThan(time + 20));
    }

    it.each<[string, (state: GameState, fault: () => never) => void]>([
        ['something waiting on game time', (state, fault) => state.setTimeout(fault, 10)],
        ['a scene change', (state, fault) => {
            state.sceneChangeDelay = 10;
            state.changeScene('travel', fault);
        }],
        ["an object's every tick", (state, fault) => {
            [...state.objects.values()][0].tick = fault;
        }],
    ])('logs an error thrown by %s, and carries on', async (_description, arrange) => {
        const { room, shipClient } = await setup();
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
        const fault = new Error('faulty card');
        const thrower = vi.fn(() => {
            throw fault;
        });

        arrange(room.state, thrower as () => never);
        runForReal(room);

        await vi.waitFor(() => expect(logged).toHaveBeenCalledWith(expect.any(String), fault));
        await expectToCarryOn(room);
        expect(room.clients.getById(shipClient.sessionId)).toBeDefined();
        logged.mockRestore();
    });

    it("doesn't log refusing a client as an error", async () => {
        const { room } = await setup(false);
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

        await expect(connect(room, { type: 'crew', crewId: 'none' })).rejects.toMatchObject({ code: joinRefusalCodes.noSuchCrew });

        expect(logged).not.toHaveBeenCalled();
        logged.mockRestore();
    });
});

describe('GameRoom ticks', () => {
    it("don't play all the time that the host computer was asleep, or go back if its clock is put right", async () => {
        const setTimestep = vi.spyOn(GameRoom.prototype, 'setTimestep');
        const room = await rooms.getServer().createRoom<GameRoom>(roomIdentifier);
        const tick = setTimestep.mock.calls[0][0]!;
        setTimestep.mockRestore();
        room.setTimestep();

        const time = room.state.currentTime;
        tick(50);
        expect(room.state.currentTime).toBe(time + 50);

        tick(20 * 60_000);
        const timeOnWaking = room.state.currentTime;
        expect(timeOnWaking).toBeGreaterThan(time + 50);
        expect(timeOnWaking).toBeLessThan(time + 1000);

        tick(-5000);
        expect(room.state.currentTime).toBe(timeOnWaking);
    });
});
