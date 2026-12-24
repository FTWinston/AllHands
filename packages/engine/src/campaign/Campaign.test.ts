import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { isCrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { antimatterRewards, baseOrderPrice, cardSellPrice, getAntimatterReward, getOrderPrice, getShopCardPrice, minDeckSize, shopCardPrices } from 'common-data/features/ships/utils/antimatter';
import { boardingMs, QuarantineGateEncounter } from 'content/sectors/sector1/quarantineGate/quarantineGate.engine';
import { relayScenarioId } from 'content/sectors/sector1/quietRunning/QuietRunningEncounter.engine';
import { fluxLimit } from 'content/systems/engineer/engineer.shared';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { CardState } from 'src/state/CardState';
import { MotionKeyframe } from 'src/state/MotionKeyframe';
import { PlayerShip } from 'src/state/PlayerShip';
import { leaveSectorStart, seededRandom, settleRewards, setupGameRoom, startCampaign } from 'src/testUtils';
import { getHostileShips } from 'src/utils/shipQueries';
import { describe, expect, it, vi } from 'vitest';
import { getSynergyCardTypes } from '../cards/cardSynergies';
import { playerShipSetup } from './playerShipSetup';
import { sectorThemes } from './sectorThemes';
import { shopCardCount } from './stationShop';
import { deliveryCardCount } from './workOrders';
import type { Campaign } from './Campaign';
import type { EngineSystemTargetCardDefinition } from 'src/cards/EngineCardDefinition';
import type { GameState } from 'src/state/GameState';
import type { HullSystemTile } from 'src/state/systems/engineer/HullSystemTile';

const rooms = setupGameRoom();

/** Takes the gate's master's shields down, turns the keys beside it, and has the keepers' boat dock and stay docked, as a crew that knew what it was doing would. */
function openQuarantineGate(campaign: Campaign, encounter: QuarantineGateEncounter) {
    const { state } = campaign;
    const master = encounter.master!;
    const at = master.getPosition(state.currentTime);
    (master.engineerState.systems.find(tile => tile.system === 'hull') as HullSystemTile).setShield(0);
    campaign.tick(0);

    for (const ship of [...state.objects.values()].filter((object): object is PlayerShip => object instanceof PlayerShip)) {
        ship.setMotion(new MotionKeyframe(state.currentTime, at.x, at.y, 0));
        for (const tile of ship.engineerState.systems.filter(candidate => isCrewRoleName(candidate.system))) {
            tile.addEffect('keyTurned');
        }
    }
    campaign.tick(0);

    encounter.keepersBoat!.setMotion(new MotionKeyframe(state.currentTime, at.x, at.y, 0));
    campaign.tick(0);
    state.currentTime += boardingMs;
    campaign.tick(0);
}

function createCampaign(shipCount = 1, seed = 11) {
    const state = rooms.createState(seededRandom(seed));
    return { state, ...startCampaign(state, shipCount) };
}

/** Meets whatever objective the running encounter has. */
function completeEncounter(campaign: Campaign) {
    const { state } = campaign;
    const encounter = campaign.activeEncounter!;

    switch (encounter.node.objective?.type) {
        case 'boss':
            state.getObjectByScenarioId('boss')!.destroy();
            break;
        case 'clear':
            for (const hostile of getHostileShips(state)) {
                hostile.destroy();
            }
            break;
        case 'survive':
            state.currentTime += encounter.objectiveEndTime;
            campaign.tick(0);
            break;
        case 'reach': {
            const at = state.getObjectByScenarioId(relayScenarioId)!.getPosition(state.currentTime);
            for (const ship of [...state.objects.values()].filter((object): object is PlayerShip => object instanceof PlayerShip)) {
                ship.setMotion(new MotionKeyframe(state.currentTime, at.x, at.y, 0));
            }
            campaign.tick(0);
            break;
        }
        default:
            if (encounter instanceof QuarantineGateEncounter) {
                openQuarantineGate(campaign, encounter);
            } else {
                // These tests are about the campaign, not how each encounter is won, and which encounters a route meets depends on the seed.
                (encounter as unknown as { complete(outcome: 'success'): void }).complete('success');
            }
            break;
    }

    expect(state.encounter!.outcome).toBe('success');
    settleRewards(campaign);
}

/** Dismisses the intro, leaves the outfitting station, then flies the first available route to the boss. Leaves the game at the sector outro. */
function playSector(campaign: Campaign, ship: PlayerShip) {
    const { state } = campaign;
    expect(state.phase).toBe('sectorIntro');
    expect(campaign.dismissMessage()).toBe(true);
    expect(state.encounterKind).toBe('outfitting');
    settleRewards(campaign);
    expect(campaign.warpAway(ship)).toBe(true);

    while (state.phase === 'map') {
        expect(campaign.selectRoute(ship, state.map!.availableNodeIds[0])).toBe(true);
        expect(state.phase).toBe('encounter');
        completeEncounter(campaign);
        expect(campaign.warpAway(ship)).toBe(true);
        settleRewards(campaign);
    }

    expect(state.phase).toBe('sectorOutro');
}

function handIds(hand: Iterable<{ id: number }>) {
    return [...hand].map(card => card.id);
}

describe('Campaign phase flow', () => {
    it('starts in the first sector intro, with game time stopped', () => {
        const { state, campaign } = createCampaign();

        expect(state.phase).toBe('sectorIntro');
        expect(state.outcome).toBeNull();
        expect(state.message).toMatchObject({ kind: 'intro', title: sectorThemes[0].name });
        expect(state.map!.sectorNumber).toBe(1);
        expect(state.map!.sectorCount).toBe(3);
        expect(state.map!.currentNodeId).toBe(state.map!.startNodeId);
        expect([...state.map!.visitedNodeIds]).toEqual([state.map!.startNodeId]);
        expect([...state.map!.availableNodeIds]).toEqual([...state.map!.getNode(state.map!.startNodeId)!.next]);
        expect(state.encounter).toBeNull();
        expect(campaign.isInEncounter).toBe(false);
    });

    it('only a message dismissal advances out of the intro', () => {
        const { state, campaign, ships } = createCampaign();
        const nodeId = state.map!.availableNodeIds[0];

        expect(campaign.selectRoute(ships[0], nodeId)).toBe(false);
        expect(campaign.warpAway(ships[0])).toBe(false);
        expect(state.phase).toBe('sectorIntro');

        expect(campaign.dismissMessage()).toBe(true);
        expect(state.phase).toBe('encounter');
        expect(state.encounterKind).toBe('outfitting');
        expect(state.map!.currentNodeId).toBe(state.map!.startNodeId);
        expect(state.message).toBeNull();
        expect(campaign.dismissMessage()).toBe(false);
    });

    it('offers each of the next nodes as a helm route card and a science long range sensor reading', () => {
        const { state, campaign, ships } = createCampaign();
        leaveSectorStart(campaign);

        const available = [...state.map!.availableNodeIds];
        const [ship] = ships;

        const helmCards = [...ship.helmState.nonEncounterCards];
        expect(helmCards).toHaveLength(available.length);

        for (const card of helmCards) {
            expect(card.kind).toBe('route');
            expect(available).toContain(card.route!.nodeId);
        }

        const destinations = [...ship.scienceState.destinations];
        expect(destinations.map(destination => destination.id).sort()).toEqual([...available].sort());
        for (const destination of destinations) {
            const node = state.map!.getNode(destination.id)!;
            expect(destination).toMatchObject({ kind: node.kind, name: node.name, environment: node.environment });
            expect(destination.request).toBe(node.request);
        }

        expect(ship.scienceState.nonEncounterCards).toHaveLength(0);
        expect(ship.tacticalState.nonEncounterCards).toHaveLength(0);
        expect(ship.engineerState.nonEncounterCards).toHaveLength(0);
        expect(helmCards.map(card => card.route!.nodeId).sort()).toEqual([...available].sort());
    });

    it('rejects route selections that are not currently available', () => {
        const { state, campaign, ships } = createCampaign();
        leaveSectorStart(campaign);

        const available = new Set(state.map!.availableNodeIds);
        const unavailable = state.map!.nodes.find(node => !available.has(node.id))!;

        expect(campaign.selectRoute(ships[0], unavailable.id)).toBe(false);
        expect(campaign.selectRoute(ships[0], 'nope')).toBe(false);
        expect(state.phase).toBe('map');
        expect(state.map!.currentNodeId).toBe(state.map!.startNodeId);
    });

    it('stops ship systems on the map, and starts them again in the encounter', () => {
        const { state, campaign, ships } = createCampaign();
        const [ship] = ships;
        leaveSectorStart(campaign);

        const startTime = state.currentTime;
        const hand = handIds(ship.helmState.hand);
        const deck = handIds(ship.helmState.deck);

        // Time on the map neither draws nor discards.
        for (let i = 0; i < 12; i++) {
            state.tick(5000);
        }

        expect(state.currentTime).toBeGreaterThan(startTime);
        expect(handIds(ship.helmState.hand)).toEqual(hand);
        expect(handIds(ship.helmState.deck)).toEqual(deck);

        campaign.selectRoute(ship, state.map!.availableNodeIds[0]);
        expect(ship.helmState.nonEncounterCards).toHaveLength(0);
        expect(ship.scienceState.destinations).toHaveLength(0);

        // The first encounter tick has a normal delta, and the reactor starts a fresh draw cycle from now.
        expect(ship.helmState.hand.length).toBeGreaterThan(0);
    });

    it('only runs crew card generation timers during an encounter', () => {
        const { state, campaign, ships } = createCampaign();
        const [ship] = ships;
        const crewSystems = [ship.helmState, ship.scienceState, ship.tacticalState, ship.engineerState];
        const timers = () => crewSystems.map(system => system.cardGeneration);

        expect(timers()).toEqual([null, null, null, null]);
        leaveSectorStart(campaign);
        state.tick(5000);
        expect(timers()).toEqual([null, null, null, null]);

        campaign.selectRoute(ship, state.map!.availableNodeIds[0]);
        expect(timers().some(timer => timer !== null)).toBe(true);

        completeEncounter(campaign);
        campaign.warpAway(ship);
        expect(state.phase).toBe('map');
        expect(timers()).toEqual([null, null, null, null]);
        expect(ship.engineerState.systems.some(tile => tile.generating)).toBe(false);
    });

    it('selecting a route starts the encounter and narrows the next choices', () => {
        const { state, campaign, ships } = createCampaign();
        leaveSectorStart(campaign);

        const nodeId = state.map!.availableNodeIds[0];
        const node = state.map!.getNode(nodeId)!;
        expect(campaign.selectRoute(ships[0], nodeId)).toBe(true);

        expect(state.phase).toBe('encounter');
        expect(state.map!.currentNodeId).toBe(nodeId);
        expect([...state.map!.visitedNodeIds]).toEqual([state.map!.startNodeId, nodeId]);
        expect([...state.map!.availableNodeIds]).toEqual([...node.next]);
        expect(state.encounter).toMatchObject({ encounterId: node.encounterId, name: node.name, outcome: null });

        // The route choice is final, and cannot be repeated.
        expect(campaign.selectRoute(ships[0], node.next[0])).toBe(false);
        expect(state.map!.currentNodeId).toBe(nodeId);
    });

    it('offers Warp Away only once the objective is met, and it returns to the map', () => {
        const { state, campaign, ships } = createCampaign();
        const [ship] = ships;
        leaveSectorStart(campaign);
        campaign.selectRoute(ship, state.map!.availableNodeIds[0]);

        const objectiveKind = campaign.activeEncounter!.node.objective?.type;
        expect(objectiveKind).toBeDefined();
        const hasWarpCard = () => ship.helmState.hand.some(card => card.type === 'warpAway');

        expect(hasWarpCard()).toBe(false);
        expect(campaign.warpAway(ship)).toBe(false);
        expect(state.phase).toBe('encounter');

        completeEncounter(campaign);
        expect(hasWarpCard()).toBe(true);
        expect(ship.scienceState.hand.some(card => card.type === 'warpAway')).toBe(false);

        const currentNodeId = state.map!.currentNodeId;
        const next = [...state.map!.getNode(currentNodeId!)!.next];
        expect(campaign.warpAway(ship)).toBe(true);

        expect(state.phase).toBe('map');
        expect(state.encounter).toBeNull();
        expect(hasWarpCard()).toBe(false);
        expect(campaign.isInEncounter).toBe(false);
        expect([...state.objects.values()].every(object => object instanceof PlayerShip)).toBe(true);
        expect([...state.map!.availableNodeIds]).toEqual(next);

        // Helm gets the route cards once the salvage is settled.
        expect(ship.salvage).toHaveLength(3);
        expect(handIds(ship.helmState.nonEncounterCards)).toHaveLength(0);
        settleRewards(campaign);
        expect(handIds(ship.helmState.nonEncounterCards)).toHaveLength(next.length);
        expect(campaign.warpAway(ship)).toBe(false);
    });

    it('leaves behind whatever was about to happen in an encounter, such as a torpedo landing', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        leaveSectorStart(campaign);
        campaign.selectRoute(ship, state.map!.availableNodeIds[0]);
        completeEncounter(campaign);
        const health = ship.hullState.health;
        state.setTimeout(() => ship.hullState.adjustHealth(-1), 1200);

        campaign.warpAway(ship);
        expect(state.phase).toBe('map');
        state.tick(2000);

        expect(ship.hullState.health).toBe(health);
    });

    it('ignores warp attempts from a ship that was not given the card', () => {
        const { state, campaign, ships } = createCampaign(2);
        leaveSectorStart(campaign);
        campaign.selectRoute(ships[0], state.map!.availableNodeIds[0]);
        completeEncounter(campaign);

        const stranger = new PlayerShip(state, playerShipSetup);
        expect(campaign.warpAway(stranger)).toBe(false);
        expect(state.phase).toBe('encounter');
    });

    it('playing a helm route card starts that encounter', () => {
        const { state, campaign, ships } = createCampaign();
        const [ship] = ships;
        leaveSectorStart(campaign);

        const routeCard = ship.helmState.nonEncounterCards[0];
        const { nodeId } = routeCard.route!;
        expect(campaign.selectRoute(ship, nodeId)).toBe(true);

        expect(state.phase).toBe('encounter');
        expect(state.map!.currentNodeId).toBe(nodeId);
        expect(ship.helmState.nonEncounterCards).toHaveLength(0);
    });

    it('runs through all three sectors to victory', () => {
        const { state, campaign, ships } = createCampaign();
        const mapIds: string[] = [];

        for (let sector = 0; sector < sectorThemes.length; sector++) {
            expect(state.map!.sectorNumber).toBe(sector + 1);
            mapIds.push(state.map!.sectorId);
            playSector(campaign, ships[0]);

            expect(state.message).toMatchObject({ kind: 'outro', title: sectorThemes[sector].name });
            expect(state.map!.currentNodeId).toBe(state.map!.bossNodeId);
            expect(state.gameStatus).not.toBe('ended');

            // Only a dismissal moves on from an outro.
            expect(campaign.selectRoute(ships[0], 'x')).toBe(false);
            expect(campaign.warpAway(ships[0])).toBe(false);
            expect(state.phase).toBe('sectorOutro');

            expect(campaign.dismissMessage()).toBe(true);
            if (sector < sectorThemes.length - 1) {
                expect(state.phase).toBe('sectorIntro');
                expect(state.message).toMatchObject({ kind: 'intro', title: sectorThemes[sector + 1].name });
            }
        }

        expect(new Set(mapIds).size).toBe(3);
        expect(state.outcome).toBe('victory');
        expect(state.gameStatus).toBe('ended');
        expect(state.message).toBeNull();
        expect(campaign.dismissMessage()).toBe(false);
    });

    it('starts every encounter already complete, with nothing spawned, when dev auto win is on', () => {
        const { state, campaign, ships } = createCampaign();
        const [ship] = ships;
        state.devAutoWin = true;
        leaveSectorStart(campaign);

        while (state.phase === 'map') {
            expect(campaign.selectRoute(ship, state.map!.availableNodeIds[0])).toBe(true);
            expect(state.encounter!.outcome).toBe('success');
            expect(state.encounter!.objectiveEndTime).toBe(0);
            expect([...state.objects.values()].every(object => object instanceof PlayerShip)).toBe(true);
            expect(ship.helmState.hand.some(card => card.type === 'warpAway')).toBe(true);
            expect(campaign.warpAway(ship)).toBe(true);
            settleRewards(campaign);
        }

        expect(state.phase).toBe('sectorOutro');
    });

    it('is defeated when the last player ship is destroyed', () => {
        const { state, campaign, ships } = createCampaign();
        leaveSectorStart(campaign);
        campaign.selectRoute(ships[0], state.map!.availableNodeIds[0]);

        ships[0].destroy();

        expect(state.outcome).toBe('defeat');
        expect(state.gameStatus).toBe('ended');
        expect(state.message).toMatchObject({ kind: 'defeat', text: sectorThemes[0].defeatMessage });
        expect(state.encounter).toBeNull();
        expect(campaign.selectRoute(ships[0], 'x')).toBe(false);
    });

    it('keeps playing while at least one player ship survives', () => {
        const { state, campaign, ships } = createCampaign(2);
        leaveSectorStart(campaign);
        campaign.selectRoute(ships[0], state.map!.availableNodeIds[0]);

        ships[1].destroy();
        expect(state.phase).toBe('encounter');
        expect(state.outcome).toBeNull();

        ships[0].destroy();
        expect(state.gameStatus).toBe('ended');
        expect(state.outcome).toBe('defeat');
    });
});

describe('Campaign scene changes', () => {
    /** Wait out a short scene change delay, then let the room's clock run the scheduled change. */
    async function finishSceneChange() {
        await new Promise(resolve => setTimeout(resolve, 40));
        rooms.getClock().tick();
    }

    it('fades out before travelling from the map to an encounter, ignoring further routes meanwhile', async () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        leaveSectorStart(campaign);
        state.sceneChangeDelay = 20;

        const [first, second] = state.map!.availableNodeIds;
        expect(campaign.selectRoute(ship, first)).toBe(true);
        expect(state.sceneChange).toBe('travel');
        expect(state.phase).toBe('map');
        expect(campaign.selectRoute(ship, second ?? first)).toBe(false);

        await finishSceneChange();

        expect(state.sceneChange).toBeNull();
        expect(state.phase).toBe('encounter');
        expect(state.map!.currentNodeId).toBe(first);
    });

    it('keeps the sector intro message until screens have faded out, but only lets it be dismissed once', async () => {
        const { state, campaign } = createCampaign();
        state.sceneChangeDelay = 20;

        expect(campaign.dismissMessage()).toBe(true);
        expect(state.sceneChange).toBe('travel');
        expect(state.message).toMatchObject({ kind: 'intro' });
        expect(campaign.dismissMessage()).toBe(false);

        await finishSceneChange();

        expect(state.message).toBeNull();
        expect(state.encounterKind).toBe('outfitting');
    });

    it('gives screens the same real time to fade however fast the game is running', async () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        leaveSectorStart(campaign);
        state.sceneChangeDelay = 20;
        state.timeScale = 0.1;

        campaign.selectRoute(ship, state.map!.availableNodeIds[0]);
        await finishSceneChange();

        expect(state.sceneChange).toBeNull();
        expect(state.phase).toBe('encounter');
    });

    it('fades out before warping away from a completed encounter', async () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        leaveSectorStart(campaign);
        campaign.selectRoute(ship, state.map!.availableNodeIds[0]);
        completeEncounter(campaign);
        state.sceneChangeDelay = 20;

        expect(campaign.warpAway(ship)).toBe(true);
        expect(state.sceneChange).toBe('travel');
        expect(state.phase).toBe('encounter');

        await finishSceneChange();

        expect(state.sceneChange).toBeNull();
        expect(state.phase).toBe('map');
    });
});

describe('Campaign ships that have warped away', () => {
    /** Two ships, whose fight is over. The first has warped away, and the second is still there. */
    function warpFirstShipAway() {
        const created = createCampaign(2);
        created.campaign.dismissMessage();
        created.campaign.devLoadEncounter('skirmish');
        completeEncounter(created.campaign);
        expect(created.campaign.warpAway(created.ships[0])).toBe(true);
        return created;
    }

    const allHealth = (ship: PlayerShip) => ship.engineerState.systems.map(tile => tile.health);

    /** Let game time pass, in steps as long as the game's. */
    function pass(state: GameState, durationMs: number) {
        for (let elapsed = 0; elapsed < durationMs; elapsed += 50) {
            state.tick(50);
        }
    }

    it('aren\'t hurt by hits, while the ships still there are', () => {
        const { ships: [first, second] } = warpFirstShipAway();
        const before = allHealth(first);
        const { shield } = first.hullState;
        const hitReceived = vi.fn();
        first.hitReceived.addListener('test', hitReceived);
        first.helmState.adjustEffectLevel('momentum', 2);

        expect(first.damage({ amount: 200, traits: ['irradiating', 'draining'], targetSystem: 'hull' })).toBe(0);

        expect(allHealth(first)).toEqual(before);

        // Nothing else that a hit does happens either.
        expect(first.hullState.shield).toBe(shield);
        expect(hitReceived).not.toHaveBeenCalled();
        expect(first.helmState.momentumLevel).toBe(2);
        expect(first.hullState.hasEffect('irradiated')).toBe(false);
        expect(first.hullState.hasEffect('drained')).toBe(false);

        second.damage({ amount: 5, traits: [], targetSystem: 'helm' });
        expect(second.helmState.health).toBeLessThan(second.helmState.maxHealth);
    });

    it('aren\'t hurt by status effects, or losing their shields', () => {
        const { state, ships } = warpFirstShipAway();
        const [first, second] = ships;
        const before = allHealth(first);

        for (const ship of ships) {
            ship.hullState.adjustEffectLevel('irradiated', 1);
            ship.helmState.adjustEffectLevel('feedback', 1);
            ship.helmState.scheduledDraw.invoke();
            // Enough to overload the system.
            ship.scienceState.adjustEffectLevel('flux', fluxLimit);
            // Damages the volatile hull cards.
            ship.hullState.adjustShield(-ship.hullState.maxShield);
        }
        pass(state, 5_000);

        expect(allHealth(first)).toEqual(before);
        for (const system of [second.hullState, second.helmState, second.scienceState]) {
            expect(system.health).toBeLessThan(system.maxHealth);
        }
    });

    it.each([['reactorBreach', 'reactor'], ['autoDestructing', 'engineer']] as const)('aren\'t destroyed by %s running out', (effect, system) => {
        const { state, campaign, ships: [first, second] } = warpFirstShipAway();
        first.engineerState.getTile(system).addEffect(effect);
        const before = allHealth(second);

        pass(state, 30_000);

        expect(first.engineerState.getTile(system).hasEffect(effect)).toBe(false);
        expect(state.objects.has(first.id)).toBe(true);
        // It isn't there to explode, either.
        expect(allHealth(second)).toEqual(before);

        expect(campaign.warpAway(second)).toBe(true);
        expect(state.phase).toBe('map');
    });

    it('can still be repaired, but not stripped for parts', () => {
        const { ships: [ship] } = warpFirstShipAway();
        const { engineerState, helmState } = ship;
        const play = (type: 'cannibalise' | 'juryRig') => engineerState.playSystemCard(getCardDefinition(type) as EngineSystemTargetCardDefinition, 'helm', { cost: 0, cards: 1 });

        // Its cards wouldn't be damaged, so the parts would come from nothing.
        expect(play('cannibalise')).toBe(false);
        expect(helmState.hasEffect('cannibalised')).toBe(false);

        ship.hasWarpedAway = false;
        helmState.adjustHealth(-2);
        ship.hasWarpedAway = true;
        expect(play('juryRig')).toBe(true);
        expect(helmState.health).toBe(helmState.maxHealth - 1);
    });

    it('can be hurt again once the next encounter starts', () => {
        const { state, campaign, ships: [first, second] } = warpFirstShipAway();
        expect(campaign.warpAway(second)).toBe(true);
        settleRewards(campaign);
        campaign.selectRoute(first, state.map!.availableNodeIds[0]);
        expect(state.phase).toBe('encounter');

        first.damage({ amount: 5, traits: [], targetSystem: 'helm' });
        expect(first.helmState.health).toBeLessThan(first.helmState.maxHealth);
    });

    it('still reach the map if they\'re hit as the screens fade out', async () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        campaign.devLoadEncounter('skirmish');
        completeEncounter(campaign);
        state.sceneChangeDelay = 20;
        ship.hullState.adjustHealth(1 - ship.hullState.health);
        ship.hullState.setShield(0);

        expect(campaign.warpAway(ship)).toBe(true);
        ship.damage({ amount: 50, traits: [], targetSystem: 'hull' });

        await new Promise(resolve => setTimeout(resolve, 40));
        rooms.getClock().tick();

        expect(state.gameStatus).not.toBe('ended');
        expect(state.phase).toBe('map');
    });
});

describe('Campaign antimatter rewards', () => {
    it('starts every player ship with no antimatter', () => {
        const { ships } = createCampaign(2);

        expect(ships.map(ship => ship.antimatter)).toEqual([0, 0]);
    });

    it.each([
        ['skirmish', antimatterRewards.combat],
        ['survive', antimatterRewards.combat],
        ['bossA', antimatterRewards.boss],
        ['repairStation', 0],
    ])('awards each ship the right amount for completing %s, once', (encounterId, reward) => {
        const { campaign, ships } = createCampaign(2);
        campaign.dismissMessage();
        expect(campaign.devLoadEncounter(encounterId)).toBe(true);

        expect(ships.map(ship => ship.antimatter)).toEqual([0, 0]);
        completeEncounter(campaign);
        expect(ships.map(ship => ship.antimatter)).toEqual([reward, reward]);

        // Nothing more on leaving.
        for (const ship of ships) {
            campaign.warpAway(ship);
        }

        expect(ships.map(ship => ship.antimatter)).toEqual([reward, reward]);
    });

    it('awards more for elite encounters, accumulating across a sector', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        leaveSectorStart(campaign);
        let expected = 0;
        let elitesVisited = 0;

        while (state.phase === 'map') {
            // Prefer an elite route where one is offered, so the elite reward is covered.
            const nodeId = state.map!.availableNodeIds.find(id => state.map!.getNode(id)!.elite === true) ?? state.map!.availableNodeIds[0];
            const node = state.map!.getNode(nodeId)!;
            campaign.selectRoute(ship, nodeId);
            expect(state.encounterKind).toBe(node.kind);

            completeEncounter(campaign);
            expected += getAntimatterReward(node);
            elitesVisited += node.elite ? 1 : 0;
            expect(ship.antimatter).toBe(expected);

            campaign.warpAway(ship);
            settleRewards(campaign);
            expect(state.encounterKind).toBeNull();
            expect(state.encounterId).toBeNull();
        }

        expect(elitesVisited).toBeGreaterThan(0);
        expect(expected).toBeGreaterThan(antimatterRewards.boss);
    });
});

describe('getAntimatterReward', () => {
    it('awards 10 for combat, 30 for elite combat, 50 for bosses, and nothing for repair stations', () => {
        expect(getAntimatterReward({ kind: 'combat' })).toBe(10);
        expect(getAntimatterReward({ kind: 'combat', elite: false })).toBe(10);
        expect(getAntimatterReward({ kind: 'combat', elite: true })).toBe(30);
        expect(getAntimatterReward({ kind: 'boss' })).toBe(50);
        expect(getAntimatterReward({ kind: 'repair' })).toBe(0);
    });
});

describe('Campaign stations', () => {
    /** Starts a campaign at a repair station. */
    function createAtStation(shipCount = 1) {
        const created = createCampaign(shipCount);
        created.campaign.dismissMessage();
        expect(created.campaign.devLoadEncounter('repairStation')).toBe(true);
        expect(created.campaign.isAtStation).toBe(true);
        return created;
    }

    it('starts with every deck complete, before the first encounter', () => {
        const { ships: [ship] } = createCampaign();

        for (const system of [ship.helmState, ship.scienceState, ship.tacticalState, ship.engineerState]) {
            expect(system.hand.length).toBe(0);
        }
        expect(ship.helmState.deck.length).toBe(playerShipSetup.helm.cards.length);
        expect(ship.tacticalState.deck.length).toBe(playerShipSetup.tactical.cards.length);
    });

    it('does not deal hands or simulate systems at a station', () => {
        const { state, ships: [ship] } = createAtStation();

        expect(ship.tacticalState.deck.length).toBe(playerShipSetup.tactical.cards.length);
        expect(ship.tacticalState.cardGeneration).toBeNull();
        expect(state.isSimulatingSystems).toBe(false);

        // Helm only holds the Warp Away card.
        expect(ship.helmState.hand.map(card => card.type)).toEqual(['warpAway']);
    });

    it('gives helm Warp Away on arriving at a repair station, ready to leave straight away', () => {
        const { state, campaign, ships: [ship] } = createAtStation();

        expect(state.encounter!.outcome).toBe('success');
        expect(ship.helmState.hand.map(card => card.type)).toEqual(['warpAway']);

        expect(campaign.warpAway(ship)).toBe(true);
        expect(state.phase).toBe('map');
    });

    it('is not at a station during a combat encounter', () => {
        const { campaign } = createCampaign();
        campaign.dismissMessage();
        campaign.devLoadEncounter('skirmish');

        expect(campaign.isAtStation).toBe(false);
    });

    it('re-orders deck cards at a station, keeping the order for later encounters', () => {
        const { campaign, ships: [ship] } = createAtStation();
        const deck = ship.helmState.deck;
        const lastCard = deck[deck.length - 1];

        expect(campaign.economy.moveDeckCard(ship, ship.helmState, lastCard.id, 0)).toBe(true);
        expect(deck[0]).toBe(lastCard);
        const order = handIds(deck);

        expect(campaign.warpAway(ship)).toBe(true);
        expect(handIds(ship.helmState.deck)).toEqual(order);

        // The first card in the deck is dealt first.
        campaign.devLoadEncounter('skirmish');
        expect(ship.helmState.hand[0]).toBe(lastCard);
    });

    it('rejects re-ordering outside a station', () => {
        const { campaign, ships: [ship] } = createCampaign();
        const deck = ship.helmState.deck;
        const order = handIds(deck);

        expect(campaign.economy.moveDeckCard(ship, ship.helmState, deck[deck.length - 1].id, 0)).toBe(false);
        expect(handIds(deck)).toEqual(order);
    });

    it('sells deck cards at a station for antimatter', () => {
        const { campaign, ships: [ship] } = createAtStation();
        const deck = ship.tacticalState.deck;
        const card = deck[3];

        expect(campaign.economy.sellDeckCard(ship, ship.tacticalState, card.id)).toBe(true);

        expect(deck.includes(card)).toBe(false);
        expect(deck.length).toBe(playerShipSetup.tactical.cards.length - 1);
        expect(ship.antimatter).toBe(cardSellPrice);
    });

    it('stops selling once the deck reaches the minimum size', () => {
        const { campaign, ships: [ship] } = createAtStation();
        const deck = ship.tacticalState.deck;

        while (deck.length > minDeckSize) {
            expect(campaign.economy.sellDeckCard(ship, ship.tacticalState, deck[0].id)).toBe(true);
        }

        expect(campaign.economy.sellDeckCard(ship, ship.tacticalState, deck[0].id)).toBe(false);
        expect(deck.length).toBe(minDeckSize);
        expect(ship.antimatter).toBe((playerShipSetup.tactical.cards.length - minDeckSize) * cardSellPrice);
    });

    it('rejects selling cards that are not in the deck, or away from a station', () => {
        const { campaign, ships: [ship] } = createAtStation();

        expect(campaign.economy.sellDeckCard(ship, ship.tacticalState, 9999)).toBe(false);

        expect(campaign.warpAway(ship)).toBe(true);
        expect(campaign.economy.sellDeckCard(ship, ship.tacticalState, ship.tacticalState.deck[0].id)).toBe(false);
        expect(ship.antimatter).toBe(0);
    });
});

describe('Campaign shop stations', () => {
    function createAtShop(encounterId = 'navigationBeacon', antimatter = 0) {
        const created = createCampaign();
        created.campaign.dismissMessage();
        expect(created.campaign.devLoadEncounter(encounterId)).toBe(true);
        expect(created.campaign.isAtStation).toBe(true);
        created.ships[0].addAntimatter(antimatter);
        return created;
    }

    it('stocks a shop of cards for its own crew member only, on arrival', () => {
        const { ships: [ship] } = createAtShop('armsDealer');

        expect(ship.tacticalState.shopCards.length).toBe(shopCardCount);
        for (const card of ship.tacticalState.shopCards) {
            expect(getShopCardTypes('tactical')).toContain(card.type);
        }
        for (const system of [ship.helmState, ship.scienceState, ship.engineerState]) {
            expect(system.shopCards.length).toBe(0);
        }
    });

    it('still stocks the shop and repairs the ship when dev auto win is on', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        state.devAutoWin = true;
        leaveSectorStart(campaign);
        ship.hullState.adjustHealth(-2);

        expect(campaign.devLoadEncounter('armsDealer')).toBe(true);

        expect(ship.tacticalState.shopCards.length).toBe(shopCardCount);
        expect(ship.hullState.health).toBe(ship.hullState.maxHealth);
        expect(state.encounter!.outcome).toBe('success');
    });

    it('stocks no shop at a repair station', () => {
        const created = createCampaign();
        created.campaign.dismissMessage();
        created.campaign.devLoadEncounter('repairStation');
        const [ship] = created.ships;

        expect([ship.helmState, ship.scienceState, ship.tacticalState, ship.engineerState].every(system => system.shopCards.length === 0)).toBe(true);
    });

    it('sells a card for antimatter, adding it to the bottom of the deck', () => {
        const { campaign, ships: [ship] } = createAtShop('navigationBeacon', 50);
        const helm = ship.helmState;
        const card = helm.shopCards[1];
        const deckSize = helm.deck.length;
        const maxHealth = helm.maxHealth;

        expect(campaign.economy.buyShopCard(ship, helm, card.id)).toBe(true);

        expect(ship.antimatter).toBe(50 - getShopCardPrice(card.type));
        expect(helm.deck.length).toBe(deckSize + 1);
        expect(helm.deck[helm.deck.length - 1]).toBe(card);
        expect(helm.maxHealth).toBe(maxHealth + 1);
        expect(helm.shopCards.includes(card)).toBe(false);
        expect(helm.shopCards.length).toBe(shopCardCount - 1);

        // The bought card stays in the deck after leaving.
        expect(campaign.warpAway(ship)).toBe(true);
        expect(helm.deck.includes(card)).toBe(true);
    });

    it('rejects buying without enough antimatter', () => {
        // Even the cheapest card costs more than this.
        const { campaign, ships: [ship] } = createAtShop('navigationBeacon', shopCardPrices.common - 1);
        const helm = ship.helmState;
        const deckSize = helm.deck.length;

        expect(campaign.economy.buyShopCard(ship, helm, helm.shopCards[0].id)).toBe(false);

        expect(ship.antimatter).toBe(shopCardPrices.common - 1);
        expect(helm.deck.length).toBe(deckSize);
        expect(helm.shopCards.length).toBe(shopCardCount);
    });

    it('rejects buying cards the crew member\'s shop does not offer', () => {
        const { campaign, ships: [ship] } = createAtShop('navigationBeacon', 100);

        expect(campaign.economy.buyShopCard(ship, ship.helmState, 9999)).toBe(false);
        expect(campaign.economy.buyShopCard(ship, ship.tacticalState, ship.helmState.shopCards[0].id)).toBe(false);
        expect(ship.antimatter).toBe(100);
    });

    it('clears the shop on leaving the station without warping away (e.g. by dev tools)', () => {
        const { state, campaign, ships: [ship] } = createAtShop('researchOutpost', 100);

        expect(campaign.devLoadEncounter('skirmish')).toBe(true);
        expect(state.encounterKind).toBe('combat');
        expect(state.encounterId).toBe('skirmish');
        expect(ship.scienceState.shopCards.length).toBe(0);
        expect(campaign.economy.buyShopCard(ship, ship.scienceState, 1)).toBe(false);
    });
});

describe('Campaign station departure', () => {
    function createAtShop(encounterId: 'navigationBeacon' | 'armsDealer' | 'machineShop' | 'researchOutpost', shipCount = 1) {
        const created = createCampaign(shipCount);
        created.campaign.dismissMessage();
        expect(created.campaign.devLoadEncounter(encounterId)).toBe(true);
        return created;
    }

    const hasWarpCard = (ship: PlayerShip) => ship.helmState.hand.some(card => card.type === 'warpAway');

    it('gives helm Warp Away on arrival at a shop station, alongside the shop', () => {
        const { state, campaign, ships: [ship] } = createAtShop('navigationBeacon');
        const helm = ship.helmState;

        expect(state.encounter!.outcome).toBe('success');
        expect(helm.shopCards.length).toBe(shopCardCount);
        expect(helm.hand.map(card => card.type)).toEqual(['warpAway']);

        expect(campaign.warpAway(ship)).toBe(true);
        expect(state.phase).toBe('map');
        expect(hasWarpCard(ship)).toBe(false);
    });

    it('gives the card at a repair station on arrival', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        campaign.devLoadEncounter('repairStation');

        expect(state.encounter!.outcome).toBe('success');
        expect(hasWarpCard(ship)).toBe(true);
    });

    it('gives every helm the card, and only ends once every ship has left', () => {
        const { state, campaign, ships: [first, second] } = createAtShop('researchOutpost', 2);

        expect(hasWarpCard(first)).toBe(true);
        expect(hasWarpCard(second)).toBe(true);

        expect(campaign.warpAway(second)).toBe(true);
        expect(state.phase).toBe('encounter');

        expect(campaign.warpAway(first)).toBe(true);
        expect(state.phase).toBe('map');
    });

    it('ends once the remaining ships have warped away, if another was destroyed', () => {
        const { state, campaign, ships: [first, second] } = createCampaign(2);
        campaign.dismissMessage();
        campaign.devLoadEncounter('skirmish');

        completeEncounter(campaign);
        expect(campaign.warpAway(first)).toBe(true);
        expect(state.phase).toBe('encounter');

        second.destroy();
        expect(state.phase).toBe('map');
    });

    it('leaves combat encounters unchanged: Warp Away once the objective is met', () => {
        const { campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        campaign.devLoadEncounter('skirmish');

        completeEncounter(campaign);
        expect(hasWarpCard(ship)).toBe(true);
        expect(campaign.warpAway(ship)).toBe(true);
    });
});

describe('getOrderPrice', () => {
    it('starts at the base price, rising by half again with each order, to a multiple of 5', () => {
        expect(getOrderPrice(0)).toBe(baseOrderPrice);
        expect([0, 1, 2, 3].map(getOrderPrice)).toEqual([45, 70, 100, 150]);
    });
});

describe('Campaign work orders', () => {
    function createAtShop(encounterId: 'navigationBeacon' | 'armsDealer' | 'repairStation' = 'navigationBeacon', antimatter = 500) {
        const created = createCampaign();
        created.campaign.dismissMessage();
        expect(created.campaign.devLoadEncounter(encounterId)).toBe(true);
        const [ship] = created.ships;
        ship.addAntimatter(antimatter);
        return { ...created, ship, tactical: ship.tacticalState };
    }

    function deckCard(system: { deck: Iterable<{ id: number; type: string }> }, type: string) {
        return [...system.deck].find(card => card.type === type)!;
    }

    /** Adds Precision Focus, a basic card with no synergies so no matches, to the deck, and lets the deck's cards be ordered for again. */
    function addUnmatchedCard(ship: PlayerShip, tactical: PlayerShip['tacticalState']) {
        tactical.deck.push(new CardState(ship.getCardId(), 'precisionFocus'));
        tactical.openOrders();
    }

    it('lets crew members order for deck cards with matches, at another crew member\'s shop', () => {
        const { ship, tactical } = createAtShop();
        addUnmatchedCard(ship, tactical);

        expect([...tactical.orderableCardIds]).toContain(deckCard(tactical, 'efficiency').id);
        expect([...tactical.orderableCardIds]).not.toContain(deckCard(tactical, 'precisionFocus').id);

        // There's no ordering at your own shop.
        expect(ship.helmState.orderableCardIds.length).toBe(0);
    });

    it('takes the price upfront and keeps the spec card in the deck', () => {
        const { campaign, ship, tactical } = createAtShop();
        const spec = deckCard(tactical, 'efficiency');
        const deckSize = tactical.deck.length;

        expect(campaign.economy.placeOrder(ship, tactical, spec.id)).toBe(true);

        expect(ship.antimatter).toBe(500 - baseOrderPrice);
        expect(ship.ordersPlaced).toBe(1);
        expect(tactical.pendingOrder).toBe('efficiency');
        expect(tactical.deck.length).toBe(deckSize);
        expect(tactical.deck.some(card => card.id === spec.id)).toBe(true);
    });

    it('refuses an order at your own shop, or away from a shop', () => {
        for (const encounterId of ['armsDealer', 'repairStation'] as const) {
            const { campaign, ship, tactical } = createAtShop(encounterId);

            expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'efficiency').id)).toBe(false);
            expect(tactical.orderableCardIds.length).toBe(0);
            expect(ship.antimatter).toBe(500);
        }
    });

    it('refuses an order without enough antimatter', () => {
        const { campaign, ship, tactical } = createAtShop('navigationBeacon', baseOrderPrice - 1);

        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'efficiency').id)).toBe(false);
        expect(tactical.pendingOrder).toBeNull();
        expect(ship.antimatter).toBe(baseOrderPrice - 1);
    });

    it('refuses an order for a card with no matches, or one that isn\'t in the deck', () => {
        const { campaign, ship, tactical } = createAtShop();
        addUnmatchedCard(ship, tactical);

        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'precisionFocus').id)).toBe(false);
        expect(campaign.economy.placeOrder(ship, tactical, 9999)).toBe(false);
        expect(campaign.economy.placeOrder(ship, tactical, ship.helmState.deck[0].id)).toBe(false);
        expect(ship.antimatter).toBe(500);
    });

    it('refuses a second order while one is pending', () => {
        const { campaign, ship, tactical } = createAtShop();

        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'efficiency').id)).toBe(true);
        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'laserCannon').id)).toBe(false);
        expect(ship.antimatter).toBe(500 - baseOrderPrice);
    });

    it('delivers at the next station rather than the one where it was placed, and the next order costs more', () => {
        const { campaign, ship, tactical } = createAtShop();

        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'efficiency').id)).toBe(true);
        expect(tactical.deliveryCards.length).toBe(0);

        expect(campaign.devLoadEncounter('researchOutpost')).toBe(true);

        expect(tactical.pendingOrder).toBeNull();
        expect(tactical.deliveryCards.length).toBe(deliveryCardCount);
        for (const card of tactical.deliveryCards) {
            expect(getSynergyCardTypes('efficiency')).toContain(card.type);
            expect(ship.seenCardTypes).toContain(card.type);
        }

        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'acquireLock').id)).toBe(true);
        expect(ship.antimatter).toBe(500 - getOrderPrice(0) - getOrderPrice(1));
    });

    it('carries a pending order through a combat encounter, delivering at any kind of station', () => {
        const { state, campaign, ship, tactical } = createAtShop();
        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'efficiency').id)).toBe(true);

        expect(campaign.devLoadEncounter('skirmish')).toBe(true);
        expect(state.encounterKind).toBe('combat');
        expect(tactical.pendingOrder).toBe('efficiency');

        expect(campaign.devLoadEncounter('repairStation')).toBe(true);
        expect(tactical.deliveryCards.length).toBe(deliveryCardCount);
    });

    it('puts the chosen delivered card at the bottom of the deck for free, and discards the other two', () => {
        const { campaign, ship, tactical } = createAtShop();
        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'efficiency').id)).toBe(true);
        expect(campaign.devLoadEncounter('repairStation')).toBe(true);

        const [, chosen, other] = tactical.deliveryCards;
        const antimatter = ship.antimatter;
        const deckSize = tactical.deck.length;

        expect(campaign.economy.takeDelivery(ship, tactical, chosen.id)).toBe(true);

        expect(tactical.deck.length).toBe(deckSize + 1);
        expect(tactical.deck[tactical.deck.length - 1]).toBe(chosen);
        expect(tactical.deliveryCards.length).toBe(0);
        expect(ship.antimatter).toBe(antimatter);

        expect(campaign.economy.takeDelivery(ship, tactical, other.id)).toBe(false);
        expect(tactical.deck.includes(other)).toBe(false);
    });

    it('loses an uncollected delivery, and its order, on leaving the station', () => {
        const { campaign, ship, tactical } = createAtShop();
        expect(campaign.economy.placeOrder(ship, tactical, deckCard(tactical, 'efficiency').id)).toBe(true);
        expect(campaign.devLoadEncounter('repairStation')).toBe(true);
        const [delivered] = tactical.deliveryCards;

        expect(campaign.warpAway(ship)).toBe(true);

        expect(tactical.deliveryCards.length).toBe(0);
        expect(tactical.pendingOrder).toBeNull();
        expect(campaign.economy.takeDelivery(ship, tactical, delivered.id)).toBe(false);
    });

    it('updates the orderable cards as the deck changes', () => {
        const { campaign, ship, tactical } = createAtShop();
        const efficiency = deckCard(tactical, 'efficiency');

        expect(campaign.economy.sellDeckCard(ship, tactical, efficiency.id)).toBe(true);

        expect([...tactical.orderableCardIds]).not.toContain(efficiency.id);
    });

    it('previews what an order could deliver, marking owned cards and hiding unseen ones', () => {
        const { campaign, ship, tactical } = createAtShop();
        const spec = deckCard(tactical, 'efficiency');
        // Steady Fire, which wants what Efficiency gives, is in the deck already, and it and Ionic Surge have been seen.
        tactical.deck.push(new CardState(ship.getCardId(), 'steadyFire'));
        ship.markCardTypesSeen(['ionicSurge', 'steadyFire']);

        const preview = campaign.economy.previewOrder(ship, tactical, spec.id);

        expect(preview?.specCardId).toBe(spec.id);
        expect(preview?.cards).toHaveLength(getSynergyCardTypes('efficiency').length);
        expect(preview?.cards).toContainEqual({ type: 'steadyFire', owned: true });
        expect(preview?.cards).toContainEqual({ type: 'ionicSurge', owned: false });
        expect(preview?.cards).toContainEqual({ type: null, owned: false });
    });

    it('refuses a preview where an order couldn\'t be placed', () => {
        const { campaign, ship, tactical } = createAtShop('armsDealer');

        expect(campaign.economy.previewOrder(ship, tactical, deckCard(tactical, 'efficiency').id)).toBeNull();
    });

    it('clears pending orders when the game ends', () => {
        const { state, campaign, ships: [ship] } = createCampaign();

        for (let sector = 0; sector < sectorThemes.length; sector++) {
            playSector(campaign, ship);

            if (sector < sectorThemes.length - 1) {
                expect(campaign.dismissMessage()).toBe(true);
            }
        }

        // As if an order were placed at the last station before the final boss.
        ship.tacticalState.placeOrder('efficiency');
        expect(campaign.dismissMessage()).toBe(true);

        expect(state.outcome).toBe('victory');
        expect(ship.tacticalState.pendingOrder).toBeNull();
    });
});
