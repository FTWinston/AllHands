import { createServer } from 'node:net';
import { setImmediate } from 'node:timers';
import { defineRoom } from '@colyseus/core';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { Random } from 'common-data/classes/Random';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { ShipSetupInfo, NonCrewSystemSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import { roomIdentifier } from 'common-data/utils/constants';
import { Campaign } from 'src/campaign/Campaign';
import { playerFactionId } from 'src/campaign/factions';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { sectorThemes, type SectorTheme } from 'src/campaign/sectorThemes';
import { GameRoom } from 'src/classes/GameRoom';
import { PlayerShip } from 'src/state/PlayerShip';
import { getPlayerShips } from 'src/utils/shipQueries';
import { beforeAll, afterAll, beforeEach } from 'vitest';
import type { IArray } from '@colyseus/react';
import type { IRandom } from 'common-data/types/IRandom';
import type { ServerConfig } from 'common-data/types/ServerConfig';
import type { GameState } from 'src/state/GameState';

export const testServerConfig: ServerConfig = {
    ipAddress: '127.0.0.1',
    httpPort: 0,
    pingInterval: 3000,
    simulateLatencyMs: 0,
    tickRate: 20,
    patchRate: 20,
    multiship: false,
    timeScale: 1,
};

const isPortFree = (port: number) => new Promise<boolean>((resolve) => {
    const probe = createServer();
    probe.on('error', () => resolve(false));
    probe.listen(port, () => probe.close(() => resolve(true)));
});

/**
 * A port that nothing is using, so that tests running at the same time don't collide, whether in this run or another one (in a second worktree, say).
 * It's below those that the operating system hands out, as one of those could go to another test's client before the server listens on it.
 */
export async function getFreePort() {
    for (;;) {
        const port = 10_000 + Math.floor(Math.random() * 20_000);
        if (await isPortFree(port)) {
            return port;
        }
    }
}

/** Lets messages between the server and its clients, which are all in this process, arrive and be handled. That takes turns of the event loop, rather than time. */
export async function settle() {
    for (let i = 0; i < 12; i++) {
        await new Promise(resolve => setImmediate(resolve));
    }
}

/**
 * Registers hooks that boot a Colyseus test server and give each test a fresh `GameRoom`.
 * Call at module level; call the returned `createState` inside a test.
 * The room's simulation loop is disabled so tests control time and ticking themselves.
 */
export function setupGameRoom() {
    let colyseus: ColyseusTestServer;
    let room: GameRoom;

    beforeAll(async () => {
        // boot() ignores the port when given a Server instance, so use the config form.
        // It can't be given port 0 to choose one itself, as test clients connect to the port it was given.
        colyseus = await boot({
            rooms: { [roomIdentifier]: defineRoom(GameRoom, testServerConfig) },
        } as unknown as Parameters<typeof boot>[0], await getFreePort());
    });

    afterAll(async () => {
        await colyseus.shutdown();
    });

    beforeEach(async () => {
        await colyseus.cleanup();
        room = await colyseus.createRoom<GameRoom>(roomIdentifier);
        room.setTimestep();
        // Change scenes straight away, rather than waiting for screens to fade. Tests of the fading itself can set this back.
        room.state.sceneChangeDelay = 0;
    });

    return {
        /** The current test's room state, optionally with a deterministic random source. */
        createState(random?: IRandom): GameState {
            if (random) {
                Object.assign(room.state, { random });
            }
            return room.state;
        },
        /** The current test's room clock. */
        getClock() {
            return room.clock;
        },
        getRoom() {
            return room;
        },
        getServer() {
            return colyseus;
        },
        /**
         * Connect a ship client, so the room encodes its state on each patch, as a real game does.
         * Without a client, `broadcastPatch()` discards the changes without encoding them.
         */
        async connectClient() {
            // The test server's typings only accept a plain Room, not a Room with a typed state.
            await colyseus.connectTo(room as unknown as Parameters<ColyseusTestServer['connectTo']>[0], { type: 'ship' });
            return room;
        },
    };
}

/** A deterministic random source (mulberry32), so generated content can be reproduced. */
export function seededRandom(seed: number): Random {
    let a = seed >>> 0;
    return new Random(() => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
}

type DrawMethod = 'getBoolean' | 'getFloat' | 'getInt';

/**
 * A random source for tests that need a particular outcome, so the test says what it is rather than finding a seed that happens to give it.
 *
 * Every draw is answered by a rule that says what that kind of decision returns, or else by the fallback, which by default is
 * "the minimum": the lowest float or int, the first item picked, nothing shuffled, and a boolean only when it's certain (so an accuracy 100 shot hits). So a test only specifies the decisions it
 * cares about, and the others, and how many random numbers anything draws or in what order, can change without affecting it.
 *
 * - `booleans` answers every `getBoolean`, either with a fixed value or from the chance asked about, which identifies the decision.
 * - `floats` answers every `getFloat` from the range asked about, e.g. its middle.
 * - `picking` makes `pick` choose the first item satisfying a predicate, in calls where there is one. Rules are tried in the order added.
 * - `shuffling` says how `shuffle` reorders what it's given, which is otherwise left as it is.
 * - `queue` gives the next few answers to one method's draws, then falls back again once it runs out, so an extra draw can't break it.
 *
 * ```ts
 * new TestRandom().booleans(chance => chance === HULL_FOCUS_CHANCE).picking<ShipSystem>(system => system === 'helm')
 * ```
 */
export class TestRandom implements IRandom {
    private booleanRule: boolean | ((chanceOfTrue: number) => boolean) | undefined;
    private floatRule: ((min: number, max: number) => number) | undefined;
    private shuffleRule: ((items: unknown[]) => void) | undefined;
    private readonly pickRules: ((value: never) => boolean)[] = [];
    private readonly queues: Record<DrawMethod, number[]> = { getBoolean: [], getFloat: [], getInt: [] };

    constructor(private readonly fallback: IRandom = new MinimumRandom()) {
    }

    /** Answers `getBoolean` with this, or with what it returns for the chance of true being asked about. Queued answers take priority. */
    booleans(answer: boolean | ((chanceOfTrue: number) => boolean)): this {
        this.booleanRule = answer;
        return this;
    }

    /** Answers `getFloat` with what this returns for the range being asked about, e.g. `(min, max) => (min + max) / 2`. Queued answers take priority. */
    floats(answer: (min: number, max: number) => number): this {
        this.floatRule = answer;
        return this;
    }

    /** Makes `pick` choose the first item that satisfies this, whenever one does. Otherwise it's left to the next rule, then the fallback. */
    picking<T>(matches: (value: T) => boolean): this {
        this.pickRules.push(matches as (value: never) => boolean);
        return this;
    }

    /** Makes `shuffle` reorder its items in place with this, e.g. `items => items.reverse()`. */
    shuffling(reorder: (items: unknown[]) => void): this {
        this.shuffleRule = reorder;
        return this;
    }

    /** Answers this method's next draws with these, in turn. Booleans are 1 for true, 0 for false. Once they've run out, it's back to the usual rules. */
    queue(method: DrawMethod, ...answers: (number | boolean)[]): this {
        this.queues[method].push(...answers.map(Number));
        return this;
    }

    getBoolean(chanceOfTrue: number): boolean {
        const queued = this.queues.getBoolean.shift();
        if (queued !== undefined) {
            return queued !== 0;
        }
        if (this.booleanRule === undefined) {
            return this.fallback.getBoolean(chanceOfTrue);
        }
        return typeof this.booleanRule === 'function' ? this.booleanRule(chanceOfTrue) : this.booleanRule;
    }

    getFloat(min: number, max: number): number {
        const queued = this.queues.getFloat.shift();
        if (queued !== undefined) {
            return queued;
        }
        return this.floatRule ? this.floatRule(min, max) : this.fallback.getFloat(min, max);
    }

    getInt(maxExclusive: number): number {
        return this.queues.getInt.shift() ?? this.fallback.getInt(maxExclusive);
    }

    pick<T>(values: IArray<T>): T {
        for (const matches of this.pickRules) {
            const match = [...values].find(value => matches(value as never));
            if (match !== undefined) {
                return match;
            }
        }
        return this.fallback.pick(values);
    }

    insert<T>(array: IArray<T>, value: T): void {
        this.fallback.insert(array, value);
    }

    delete<T>(values: IArray<T>): T {
        return this.fallback.delete(values);
    }

    shuffle(items: IArray<unknown>): void {
        if (this.shuffleRule) {
            this.shuffleRule(items as unknown as unknown[]);
        } else {
            this.fallback.shuffle(items);
        }
    }
}

/** The default fallback of a `TestRandom`: the lowest of every float and int, the first item picked, nothing shuffled, and a boolean true only when its chance is 1 or more. */
class MinimumRandom implements IRandom {
    getBoolean(chanceOfTrue: number) {
        return chanceOfTrue >= 1;
    }

    getFloat(min: number) {
        return min;
    }

    getInt() {
        return 0;
    }

    pick<T>(values: IArray<T>): T {
        return values[0];
    }

    insert<T>(array: IArray<T>, value: T) {
        (array as unknown as T[]).push(value);
    }

    delete<T>(values: IArray<T>): T {
        return (values as unknown as T[]).pop() as T;
    }

    shuffle() { }
}

/** Creates the player faction, one player ship per count, and a started campaign (in its first sector intro) on the state. */
export function startCampaign(state: GameState, shipCount = 1, themes: readonly SectorTheme[] = sectorThemes) {
    state.initFactions([{ id: playerFactionId }], playerFactionId);

    const ships: PlayerShip[] = [];
    for (let i = 0; i < shipCount; i++) {
        const ship = new PlayerShip(state, playerShipSetup);
        state.add(ship);
        ships.push(ship);
    }

    const campaign = new Campaign(state, themes);
    campaign.start();

    return { campaign, ships };
}

/**
 * Settles whatever the crews of the given ships (by default, every player ship) have to choose before moving on:
 * the first salvaged card is taken, each crew member takes the first of their outfitting cards, the crew votes for the first outfitting bundle,
 * and each crew member whose deck went over its cap sells its first cards.
 */
export function settleRewards(campaign: Campaign, ships: readonly PlayerShip[] = getPlayerShips(campaign.state)) {
    for (const ship of ships) {
        if (ship.salvageChooser) {
            campaign.economy.takeSalvage(ship, ship.salvageChooser, ship.salvage[0].card.id);
        }

        if (ship.outfitBundles.length > 0) {
            for (const role of crewRoleNames) {
                campaign.economy.voteBundle(ship, role, 0);
            }
        }

        for (const role of crewRoleNames) {
            const offer = ship.outfitPicks.find(candidate => candidate.role === role);
            if (offer) {
                campaign.economy.takeOutfitCard(ship, role, offer.card.id);
            }
        }

        for (const role of crewRoleNames) {
            const system = ship.getCrewSystem(role);
            while (system.excessDeckCards > 0 && campaign.economy.sellDeckCard(ship, system, system.deck[0].id)) {
                // Keep selling.
            }
        }
    }
}

/** Dismisses the sector intro, then settles the outfitting choices and warps every player ship away from the start station, onto the sector map. */
export function leaveSectorStart(campaign: Campaign) {
    campaign.dismissMessage();
    settleRewards(campaign);

    for (const ship of getPlayerShips(campaign.state)) {
        campaign.warpAway(ship);
    }
}

const minimalSystemSetup: NonCrewSystemSetupInfo = {
    cards: ['jam'],
    maxPowerLevel: 5,
    initialHandSize: 0,
};

/** A minimal, valid ship setup for tests. Spread and override per test. */
export function shipSetup(faction: string | undefined, x = 0, y = 0): ShipSetupInfo {
    return {
        name: 'Test',
        appearance: 'chevron',
        faction,
        position: { x, y, angle: 0 },
        hull: { ...minimalSystemSetup },
        reactor: { ...minimalSystemSetup, cards: ['reactorPowerHull', 'reactorPowerHelm', 'reactorPowerTactical', 'reactorPowerEngineer', 'reactorPowerScience', 'reactorPowerReactor', 'reactorPowerHull', 'reactorPowerHelm', 'reactorPowerTactical', 'reactorPowerEngineer', 'reactorPowerScience', 'reactorPowerReactor', 'reactorPowerHull', 'reactorPowerHelm', 'reactorPowerTactical', 'reactorPowerEngineer', 'reactorPowerScience', 'reactorPowerReactor'] },
        helm: { ...minimalSystemSetup },
        science: { ...minimalSystemSetup },
        tactical: { ...minimalSystemSetup, numSlots: 1 },
        engineer: { ...minimalSystemSetup },
    };
}

/**
 * Lets game time pass in small steps, as the campaign would see it, and returns everything said over comms in that time, in order.
 * Only what listens for the state's ticks (the campaign) is told, not the objects in the game, so nothing moves.
 */
export function listenToHails(state: GameState, durationMs: number, stepMs = 100): { speaker: string; text: string }[] {
    const heard: { speaker: string; text: string }[] = [];
    let current = state.hail;

    for (let elapsed = 0; elapsed < durationMs; elapsed += stepMs) {
        state.currentTime += stepMs;
        state.ticked.triggerListeners(stepMs);

        if (state.hail && state.hail !== current) {
            heard.push({ speaker: state.hail.speaker, text: state.hail.text });
        }
        current = state.hail;
    }

    return heard;
}
