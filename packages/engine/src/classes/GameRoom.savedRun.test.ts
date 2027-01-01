import fs from 'fs';
import os from 'os';
import path from 'path';
import { ArraySchema, MapSchema } from '@colyseus/schema';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { getShopRole, isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { defaultMaxDeckSize } from 'common-data/features/ships/utils/antimatter';
import { roomIdentifier, soloCrewIdentifier } from 'common-data/utils/constants';
import { sectorThemes } from 'src/campaign/sectorThemes';
import { createCrew } from 'src/crewBots/CrewBot';
import { CrewTalk } from 'src/crewBots/crewTalk';
import { tickDelayed } from 'src/crewBots/MockUp';
import { CardTracker } from 'src/crewBots/tracker';
import { CardState } from 'src/state/CardState';
import { Ship } from 'src/state/Ship';
import { settle, settleRewards, setupGameRoom, testServerConfig } from 'src/testUtils';
import { seededRandom } from 'src/utils/seededRandom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSavedRunInfo } from '../savedRun/savedRunFile';
import type { GameRoom } from './GameRoom';
import type { SavedRun } from '../savedRun/SavedRun';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';

const rooms = setupGameRoom();
let directory: string;
let savedRunFile: string;

beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'saved-run-'));
    savedRunFile = path.join(directory, 'saves', 'single-crew.json');
});

afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
    vi.restoreAllMocks();
});

/** A room with a viewscreen, still in its lobby. */
async function openRoom(options: object = {}) {
    const room = await rooms.getServer().createRoom(roomIdentifier, { savedRunFile, ...options }) as unknown as GameRoom;
    room.setTimestep();
    room.state.sceneChangeDelay = 0;
    const viewscreen = await rooms.getServer().connectTo(room as never, { type: 'ship' });
    viewscreen.onMessage('*', () => {});
    return { room, viewscreen };
}

/** A run that's underway. */
async function play(options: object = {}) {
    const { room } = await openRoom(options);
    room.startNow();
    const campaign = room.campaign!;
    const ship = room.state.crews.get(soloCrewIdentifier)!.ship!;
    return { room, campaign, ship, state: room.state };
}

type Run = Awaited<ReturnType<typeof play>>;

/** Quits to the main menu, and chooses Continue. */
async function quitAndContinue({ room }: Run) {
    await room.disconnect();
    return play({ continueRun: true });
}

const readFile = () => JSON.parse(fs.readFileSync(savedRunFile, 'utf-8')) as SavedRun;
const changeFile = (change: (run: SavedRun) => void) => {
    const run = readFile();
    change(run);
    fs.writeFileSync(savedRunFile, JSON.stringify(run));
};

/** Has a run visit every node on some way from where it is to the boss. */
function finishRoute({ sector, visitedNodeIds }: SavedRun['progress']) {
    while (visitedNodeIds.at(-1) !== sector.bossNodeId) {
        visitedNodeIds.push([...sector.nodes.find(node => node.id === visitedNodeIds.at(-1))!.next][0]);
    }
}

const getCards = (cards: Iterable<{ type: string }>) => [...cards].map(card => card.type);
const getDecks = ({ ship }: Run) => shipSystems.map(system => [...ship.getSystem(system).deck].map(card => [card.type, [...card.extraTraits.entries()]]));

function leaveStation({ campaign, ship }: Run) {
    settleRewards(campaign);
    campaign.warpAway(ship);
}

/** Goes on from the map, to a fight if there's one to choose, or else a station, or the other way around. */
function travel({ campaign, ship, state }: Run, preferred: 'fight' | 'station') {
    settleRewards(campaign);
    const map = state.map!;
    const nodes = map.availableNodeIds.map(id => map.getNode(id)!);
    const node = nodes.find(({ kind }) => isStationKind(kind) === (preferred === 'station')) ?? nodes[0];
    expect(campaign.selectRoute(ship, node.id)).toBe(true);
    return node;
}

function winFight({ campaign, ship }: Run) {
    campaign.activeEncounter!.startComplete();
    campaign.warpAway(ship);
}

/** Gets as far as the first fight. */
async function playToFight() {
    const run = await play();
    run.campaign.dismissMessage();
    leaveStation(run);
    const node = travel(run, 'fight');
    expect(node.kind).toBe('combat');
    return { ...run, node };
}

describe('GameRoom saving a run', () => {
    it('saves nothing until the first encounter, so that backing out of a new game leaves an old one alone', async () => {
        const { campaign } = await play();
        expect(fs.existsSync(savedRunFile)).toBe(false);

        campaign.dismissMessage();
        expect(readFile().progress).toMatchObject({ sectorNumber: 1, next: 'encounter' });
        expect(getSavedRunInfo(savedRunFile)).toEqual({ problem: null });
    });

    it('saves as each encounter ends, and as the next starts', async () => {
        const run = await play();
        run.campaign.dismissMessage();
        leaveStation(run);
        const { startNodeId } = readFile().progress.sector;
        expect(readFile().progress).toMatchObject({ next: 'map', visitedNodeIds: [startNodeId] });

        const node = travel(run, 'fight');
        expect(readFile().progress).toMatchObject({ next: 'encounter', visitedNodeIds: [startNodeId, node.id] });
    });

    it('deletes the save once the run is lost', async () => {
        const { state, ship } = await playToFight();
        state.remove(ship);

        expect(state.outcome).toBe('defeat');
        expect(fs.existsSync(savedRunFile)).toBe(false);
        expect(getSavedRunInfo(savedRunFile)).toBeNull();
    });

    it("doesn't save anything that dev tools start, or lose what was saved before", async () => {
        const run = await playToFight();
        const saved = readFile();

        run.campaign.devLoadEncounter(run.node.encounterId);
        winFight(run);
        expect(readFile()).toEqual(saved);

        run.state.remove(run.ship);
        expect(run.state.outcome).toBe('defeat');
        expect(readFile()).toEqual(saved);
    });

    it("doesn't save a multi-crew game, or continue one", async () => {
        await playToFight();
        const saved = readFile();

        // The server's own config beats what a room is asked for.
        vi.spyOn(testServerConfig, 'multiship', 'get').mockReturnValue(true);
        const { room } = await openRoom({ continueRun: true });
        expect([...room.state.crews.keys()]).not.toContain(soloCrewIdentifier);
        expect(room.state.isContinued).toBe(false);
        room.startNow();
        room.campaign!.dismissMessage();
        expect(readFile()).toEqual(saved);
    });

    it('carries on with the game if it can\'t be saved', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        // There can't be a folder where there's a file.
        fs.writeFileSync(path.join(directory, 'saves'), '');
        const { campaign, state } = await play();

        campaign.dismissMessage();
        expect(state.phase).toBe('encounter');
        expect(error).toHaveBeenCalledWith(expect.stringContaining('[saved run]'), expect.anything());
    });
});

describe('GameRoom continuing a run', () => {
    it('goes back to the start of the fight that the crew was in, with everything their ship had', async () => {
        const before = await playToFight();
        const { ship } = before;
        const [card] = ship.helmState.deck;
        card.addTrait('stabilised', ExtraTraitType.Normal);
        // Save again, with the ship as it would be after a few encounters.
        ship.cleanupAfterEncounter();
        ship.antimatter = 37;
        ship.ordersPlaced = 2;
        ship.lastSalvageRecipient = 'science';
        ship.engineerState.repairCapacity = 1;
        ship.tacticalState.pendingOrder = 'laserArray';
        before.campaign.progressed.triggerListeners(readFile().progress);
        const decks = getDecks(before);
        const { map } = before.state;

        const after = await quitAndContinue(before);

        expect(after.state).toMatchObject({ gameStatus: 'active', phase: 'encounter', encounterId: before.node.encounterId, message: null });
        expect(after.state.map!.currentNodeId).toBe(before.node.id);
        expect([...after.state.map!.visitedNodeIds]).toEqual([...map!.visitedNodeIds]);
        expect([...after.state.map!.availableNodeIds]).toEqual([...map!.availableNodeIds]);
        expect(after.ship).toMatchObject({ antimatter: 37, ordersPlaced: 2, lastSalvageRecipient: 'science' });
        expect(after.ship.tacticalState.pendingOrder).toBe('laserArray');
        expect(after.ship.engineerState.repairCapacity).toBe(1);
        // This is what the engineer sees.
        expect(after.ship.engineerState.getTile('helm').stabilised).toBe(1);

        // Hands are dealt as the fight starts, so put them back to compare.
        expect(after.ship.helmState.hand.length).toBeGreaterThan(0);
        after.ship.cleanupAfterEncounter();
        expect(getDecks(after)).toEqual(decks);
        expect(after.ship.helmState.getDamageBreakdown().stabilised).toBe(1);
    });

    it('goes back to the map after a fight that was won, offering the same salvage', async () => {
        const before = await playToFight();
        winFight(before);
        expect(before.state.phase).toBe('map');
        const { antimatter, salvageChooser } = before.ship;
        const salvage = getCards([...before.ship.salvage].map(offer => offer.card));
        expect(salvage).toHaveLength(3);

        const after = await quitAndContinue(before);

        expect(after.state.phase).toBe('map');
        expect(after.ship).toMatchObject({ antimatter, salvageChooser });
        expect(getCards([...after.ship.salvage].map(offer => offer.card))).toEqual(salvage);
        expect(after.ship.helmState.nonEncounterCards).toHaveLength(0);

        settleRewards(after.campaign);
        expect(after.ship.helmState.nonEncounterCards).toHaveLength(after.state.map!.availableNodeIds.length);
        expect(after.ship.helmState.cardGeneration).toBeNull();
    });

    it('arrives at a station again, with the same cards on offer', async () => {
        const before = await play();
        before.campaign.dismissMessage();
        const getPicks = ({ ship }: Run) => [...ship.outfitPicks].map(({ role, card }) => [role, card.type] as [CrewRoleName, string]);
        const picks = getPicks(before);
        expect(new Set(picks.map(([role]) => role))).toEqual(new Set(crewRoleNames));

        // What's taken there isn't kept.
        settleRewards(before.campaign);
        const after = await quitAndContinue(before);

        expect(after.campaign.isAtStation).toBe(true);
        expect(getPicks(after)).toEqual(picks);
        leaveStation(after);
        expect(after.state.phase).toBe('map');
    });

    it('arrives at a shop again, with the same stock', async () => {
        let run: Run = await playToFight();
        winFight(run);
        let shopRole = getShopRole(travel(run, 'station').kind);
        // There may not be a shop next, so go on until there is. Every sector has some, on every route.
        while (shopRole === null) {
            if (run.campaign.isAtStation) {
                leaveStation(run);
            } else {
                winFight(run);
            }
            shopRole = getShopRole(travel(run, 'station').kind);
        }

        const stock = getCards(run.ship.getCrewSystem(shopRole).shopCards);
        expect(stock).not.toHaveLength(0);
        run = await quitAndContinue(run);
        expect(getCards(run.ship.getCrewSystem(shopRole).shopCards)).toEqual(stock);
    });

    it('finishes the sector again, if that was all that was left', async () => {
        const before = await playToFight();
        changeFile(({ progress }) => {
            finishRoute(progress);
            progress.next = 'outro';
        });

        const { state, campaign } = await quitAndContinue(before);

        expect(state.phase).toBe('sectorOutro');
        expect(state.message).toMatchObject({ kind: 'outro', title: sectorThemes[0].name });
        campaign.dismissMessage();
        if (sectorThemes.length > 1) {
            expect(state).toMatchObject({ phase: 'sectorIntro' });
            expect(campaign.sectorNumber).toBe(2);
        } else {
            expect(state.outcome).toBe('victory');
            expect(fs.existsSync(savedRunFile)).toBe(false);
        }
    });

    it('can be done over and over, and carries on saving', async () => {
        let run: Run = await playToFight();
        for (let i = 0; i < 3; i++) {
            run = await quitAndContinue(run);
            expect(run.state.phase).toBe('encounter');
        }

        winFight(run);
        expect(readFile().progress.next).toBe('map');
        run = await quitAndContinue(run);
        travel(run, 'station');
        expect(readFile().progress.visitedNodeIds).toHaveLength(3);
    });

    it('waits in the lobby for every role to be claimed, with the difficulty as it was, and the ship fixed', async () => {
        const before = await play();
        before.state.runDifficulty = 'easy';
        before.state.difficulty = 'hard';
        before.campaign.dismissMessage();
        await before.room.disconnect();

        const { room, viewscreen } = await openRoom({ continueRun: true });
        expect(room.state).toMatchObject({ gameStatus: 'setup', isContinued: true, difficulty: 'hard', runDifficulty: 'easy', timeScale: 1.2 });

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        viewscreen.send('shipType', 'standard');
        // What has already been played still counts.
        viewscreen.send('difficulty', 'veryHard');
        await settle();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('Rejected ship type'));
        expect(room.state).toMatchObject({ difficulty: 'veryHard', runDifficulty: 'easy' });

        room.startNow();
        expect(room.state).toMatchObject({ phase: 'encounter', runDifficulty: 'easy' });
    });

    it('never starts with the tutorial, whatever the viewscreen last chose or asks for', async () => {
        await (await playToFight()).room.disconnect();
        const room = await rooms.getServer().createRoom(roomIdentifier, { savedRunFile, continueRun: true }) as unknown as GameRoom;
        const viewscreen = await rooms.getServer().connectTo(room as never, { type: 'ship', startsWithTutorial: true });
        viewscreen.onMessage('*', () => {});
        expect(room.state).toMatchObject({ isContinued: true, startsWithTutorial: false });

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        viewscreen.send('tutorial', true);
        await settle();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('Rejected tutorial choice'));
        expect(room.state.startsWithTutorial).toBe(false);
    });

    it('sends an encounter that it starts in to every screen', async () => {
        await (await playToFight()).room.disconnect();
        const { room, viewscreen } = await openRoom({ continueRun: true });
        room.startNow();
        room.broadcastPatch();
        await settle();

        const { state } = viewscreen as unknown as { state: GameRoom['state'] };
        const { shipId } = state.crews.get(soloCrewIdentifier)!;
        expect(state.phase).toBe('encounter');
        expect(state.objects.has(shipId!)).toBe(true);
        expect(state.objects.size).toBe(room.state.crews.get(soloCrewIdentifier)!.ship!.knownObjects.size + (room.state.crews.get(soloCrewIdentifier)!.ship!.knownObjects.has(shipId!) ? 0 : 1));
    });

    it('starts a new run once the one that was continued has been lost', async () => {
        const run = await quitAndContinue(await playToFight());
        run.state.remove(run.ship);
        await run.room.disconnect();

        const { room } = await openRoom({ continueRun: true });
        expect(room.state.isContinued).toBe(false);
        room.startNow();
        expect(room.state.phase).toBe('sectorIntro');
    });

    it('starts a new run when asked for a new game, even if the one that was continued is still saved', async () => {
        const run = await quitAndContinue(await playToFight());
        // Dev tools leave the save alone, so losing doesn't delete it.
        run.campaign.devLoadEncounter(run.state.encounterId!);
        run.state.remove(run.ship);
        await run.room.disconnect();
        expect(getSavedRunInfo(savedRunFile)).toEqual({ problem: null });

        expect((await openRoom({ continueRun: true, newGame: true })).room.state.isContinued).toBe(false);
        // It can still be chosen from the menu.
        expect((await openRoom({ continueRun: true })).room.state.isContinued).toBe(true);
    });

    it('starts a log of its own, which says which it carries on from', async () => {
        const runLogs = { directory: path.join(directory, 'logs'), source: 'test' };
        const first = await play({ runLogs });
        first.campaign.dismissMessage();
        await first.room.disconnect();
        const second = await play({ runLogs, continueRun: true });
        await second.room.disconnect();

        const logs = fs.readdirSync(runLogs.directory).map(file => fs.readFileSync(path.join(runLogs.directory, file), 'utf-8').trimEnd().split('\n').map(line => JSON.parse(line) as Record<string, unknown>));
        const [started] = logs.find(([start]) => start.continuedFrom === undefined)!;
        const [continued, ...events] = logs.find(([start]) => start.continuedFrom !== undefined)!;
        expect(continued.continuedFrom).toBe(started.runId);
        expect(continued.runId).not.toBe(started.runId);
        expect(events.slice(0, 2)).toMatchObject([{ type: 'sectorEntered', sector: 1 }, { type: 'encounterStarted' }]);
    });
});

/** Has bots play the fight that the crew is in for a while, to change all that a fight can change about their ship, before winning it for them if they haven't. */
function playFight(run: Run, seconds: number) {
    const { room, state, campaign, ship } = run;
    const crew = createCrew({
        state,
        campaign,
        ship,
        decks: Object.fromEntries(crewRoleNames.map(role => [role, getCards(ship.getCrewSystem(role).deck) as CardType[]])) as Record<CrewRoleName, CardType[]>,
        tracker: new CardTracker(ship),
        talk: new CrewTalk(1500),
        random: seededRandom(1),
        skill: 1,
        // There's no knowing which cards leave something behind.
        tryEverything: true,
        report: () => {},
    });

    // However badly they play, they mustn't lose the run.
    vi.spyOn(ship, 'destroy').mockImplementation(() => {});

    for (let elapsed = 0; elapsed < seconds * 1000 && state.encounter && !state.encounter.outcome; elapsed += 50) {
        state.tick(50);
        tickDelayed(room.clock, 50);
        for (const member of crew) {
            member.update();
        }
        ship.hullState.adjustHealth(1);
        if (ship.hullState.health === 0) {
            ship.hullState.fullyRepair();
        }
    }

    // Having won it, they may have left already.
    if (state.encounter) {
        winFight(run);
    }
}

/** What a continued ship needn't have in common with one that was never saved, wherever in the ship it is. Anything else that a save leaves out is a fault. */
const mayDiffer = new Set([
    // These lead back out of the ship.
    'world', '_world', '_ship', 'crew', '_knownObjects',
    // Cards and ships are numbered afresh.
    'nextCardId', 'deflectorCardId', 'orderableCardIds', 'contactLabels',
    // When things happen, and where the ship has been, start again with each encounter.
    'startTime', 'endTime', 'lastMovedTime', 'motion',
    // Every ship is made with these at random: how its systems are laid out for whoever scans it, and which cards will be damaged first.
    'scannedSystemIndex', 'unslotted',
    // These say nothing until a card is next drawn, or loaded into the slot.
    'lastDrawnCard', 'decayDuration',
    // The viewscreen remembers these itself, from one game to the next.
    'seenCardTypes',
]);

/** Everything about a run's ship, synced or not, by where in the ship it is. Cards are described by only what a save has of them. */
function describeShip({ ship, state }: Run): Record<string, unknown> {
    const description: Record<string, unknown> = {};
    const seen = new Set<unknown>();

    const describeValue = (place: string, value: unknown) => {
        if (value instanceof CardState) {
            description[place] = [value.type, ...value.extraTraits.keys()].join(' ');
        } else if (typeof value === 'object' && value !== null) {
            if (!seen.has(value) && (value === ship || !(value instanceof Ship))) {
                seen.add(value);
                for (const [key, item] of getParts(value)) {
                    if (!mayDiffer.has(key)) {
                        describeValue(`${place}/${key}`, item);
                    }
                }
            }
        } else if (typeof value !== 'function') {
            description[place] = value;
        }
    };

    // It forgets the last fight's ships when it first looks around, a moment into the next one.
    ship.updateKnownObjects(state.currentTime);
    // What its systems copy from each other is only brought up to date as it ticks, though no time needs to pass.
    ship.tick(0, state.currentTime);
    describeValue('', ship);
    return description;
}

function getParts(value: object): [key: string, part: unknown][] {
    if (value instanceof Map || value instanceof MapSchema) {
        return [...value.entries()].map(([key, part]) => [String(key), part]);
    }
    if (value instanceof Set || value instanceof ArraySchema || Array.isArray(value)) {
        return [...value].map((part, index) => [String(index), part]);
    }

    const parts: [string, unknown][] = [];
    // Synced fields belong to the prototype, so wouldn't be among its entries.
    for (const key in value) {
        parts.push([key, (value as Record<string, unknown>)[key]]);
    }
    return parts;
}

describe('a ship that was continued', () => {
    const shopCards = crewRoleNames.map(role => [role, getShopCardTypes(role)] as const);
    const cardsAtOnce = 8;
    const deckCount = Math.ceil(Math.max(...shopCards.map(([, types]) => types.length)) / cardsAtOnce);

    // If this fails after adding something that a ship keeps from one encounter to the next, add that to `SavedShip`.
    it.each(Array.from({ length: deckCount }, (_, index) => index))('is as it would have been without quitting, after a fight with any of the cards that shops sell (part %i)', async (part) => {
        // So that it's the same run every time.
        vi.spyOn(Math, 'random').mockReturnValue((part + 0.5) / deckCount);
        let run: Run = await playToFight();
        changeFile(({ ship: { decks } }) => {
            for (const [role, types] of shopCards) {
                const cards = types.slice(part * cardsAtOnce, (part + 1) * cardsAtOnce).map(type => ({ type }));
                decks[role] = [...cards, ...decks[role].slice(0, defaultMaxDeckSize - cardsAtOnce)];
            }
        });
        run = await quitAndContinue(run);

        playFight(run, 60);
        while (isStationKind(travel(run, 'fight').kind)) {
            leaveStation(run);
        }

        const uninterrupted = describeShip(run);
        expect(describeShip(await quitAndContinue(run))).toEqual(uninterrupted);
    });
});

describe('getSavedRunInfo', () => {
    beforeEach(async () => {
        (await play()).campaign.dismissMessage();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    it.each<[what: string, change: (run: SavedRun) => void]>([
        ['is laid out differently', run => run.version++],
        ['has a card that no longer exists', run => run.ship.decks.helm[0].type = 'gone' as never],
        ['has a work order for one', run => run.ship.pendingOrders.helm = 'gone' as never],
        ['has a ship that no longer exists', run => run.ship.type = 'gone' as never],
        ['has an encounter that no longer exists', run => run.progress.sector.nodes[1].encounterId = 'gone'],
        ['has an encounter that now asks for something else', run => run.progress.sector.nodes.find(node => node.kind === 'boss')!.objective = { type: 'reach', subject: 'gone' }],
        ['has a card that now belongs to another system', run => run.ship.decks.tactical.push(run.ship.decks.helm[0])],
        ['has a card with a trait that no longer exists', run => run.ship.decks.helm[0].traits = { gone: ExtraTraitType.Normal } as never],
        ['is in a sector that no longer exists', run => run.progress.sector.id = 'gone'],
    ])('says that a save is from another version if it %s', (_, change) => {
        changeFile(change);
        expect(getSavedRunInfo(savedRunFile)).toEqual({ problem: 'otherVersion' });
    });

    it.each<[what: string, change: (run: SavedRun) => void]>([
        ['has something missing', run => delete (run as Partial<SavedRun>).ship],
        ['has a deck missing', run => delete (run.ship.decks as Partial<SavedRun['ship']['decks']>).hull],
        ['is somewhere that isn\'t on the map', run => run.progress.visitedNodeIds.push('nowhere')],
        ['has a route that leads nowhere', run => run.progress.sector.nodes[0].next = ['nowhere']],
        ['skips part of the route', run => run.progress.visitedNodeIds.push(run.progress.sector.bossNodeId)],
        ['has nowhere left to go on the map', (run) => {
            finishRoute(run.progress);
            run.progress.next = 'map';
        }],
        ['finishes the sector before the boss', run => run.progress.next = 'outro'],
        ['has a critically damaged card', run => run.ship.decks.helm[0].traits = { critical: ExtraTraitType.Normal }],
        ['has no hull', run => run.ship.decks.hull = []],
        ['has no repair capacity', run => delete (run.ship as Partial<SavedRun['ship']>).repairCapacity],
        ['owes a negative amount', run => run.ship.antimatter = -1],
    ])('says that a save is damaged if it %s', (_, change) => {
        changeFile(change);
        expect(getSavedRunInfo(savedRunFile)).toEqual({ problem: 'damaged' });
    });

    it('says that a file which stops partway through is damaged, and leaves it be', () => {
        fs.writeFileSync(savedRunFile, fs.readFileSync(savedRunFile, 'utf-8').slice(0, 100));
        expect(getSavedRunInfo(savedRunFile)).toEqual({ problem: 'damaged' });
        expect(fs.existsSync(savedRunFile)).toBe(true);
    });
});
