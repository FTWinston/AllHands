import { getShopRole, isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { ListenableEvent } from 'src/classes/ListenableEvent';
import { getPlayerShips } from 'src/utils/shipQueries';
import { createEncounter, getDefaultNode, getEncounterDefinition, hasEncounter } from '../encounters/EncounterRegistry';
import { CardState } from '../state/CardState';
import { EncounterSummaryState } from '../state/EncounterSummaryState';
import { MotionKeyframe } from '../state/MotionKeyframe';
import { ObjectiveState } from '../state/ObjectiveState';
import { PlayerShip } from '../state/PlayerShip';
import { SectorMapState } from '../state/SectorMapState';
import { SectorMessageState } from '../state/SectorMessageState';
import { Ship } from '../state/Ship';
import { createRouteCards } from './campaignCards';
import { Economy, type EconomyContext } from './Economy';
import { playerStartPosition } from './playerShipSetup';
import { generateSector } from './SectorGenerator';
import { sectorThemes, type SectorTheme } from './sectorThemes';
import type { CampaignEvent, EncounterExit } from './CampaignEvent';
import type { CampaignProgress, CampaignStep } from './CampaignProgress';
import type { Encounter } from '../encounters/Encounter';
import type { GameObject } from '../state/GameObject';
import type { GameState } from '../state/GameState';
import type { Departures } from '../state/World';
import type { RemovalReason } from '../types/RemovalReason';
import type { GameOutcome } from 'common-data/features/sectors/types/GamePhase';
import type { SectorInfo } from 'common-data/features/sectors/types/SectorInfo';
import type { EncounterId, SectorNodeInfo } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';

/**
 * Drives the game flow: sector intro -> map -> encounter -> (warp away) -> map ... -> boss -> sector outro -> next sector,
 * ending in victory after the last outro or defeat when every player ship is lost.
 * What the crew does with their decks and antimatter along the way is up to its `economy`.
 * Methods that act on a player request return whether it was accepted; callers are responsible for checking the sender's role.
 */
export class Campaign implements Departures, EconomyContext {
    private _sectorNumber = 0;
    private sector: SectorInfo | null = null;
    private encounter: Encounter | null = null;
    private playerShipsInEncounter = new Set<PlayerShip>();
    private tearingDown = false;

    /** What the crew does with their decks and antimatter between the fights. */
    readonly economy: Economy;

    /** Fired at each step of the game's flow. What the crew is offered, and chooses, comes from the `economy`. */
    readonly happened = new ListenableEvent<CampaignEvent>();

    /** Fired just before each encounter starts, and just after it's been left, unless the run has ended: the points that a run can be carried on from. */
    readonly progressed = new ListenableEvent<CampaignProgress>();

    /** Takes charge of the game on the given state: it's told whenever time passes or an object leaves, and decides when ships can warp away. */
    constructor(
        readonly state: GameState,
        private readonly themes: readonly SectorTheme[] = sectorThemes
    ) {
        state.ticked.addListener('campaign', deltaTime => this.tick(deltaTime));
        state.objectRemoved.addListener('campaign', ({ object, reason }) => this.onObjectRemoved(object, reason));
        state.departures = this;

        this.economy = new Economy(state, this);
        this.economy.rewardsChanged.addListener('campaign', ship => this.updateDeparture(ship));
    }

    /** Which sector the crew is in, counting from 1, or 0 before the campaign starts, and during an opening encounter (see `start`). */
    get sectorNumber(): number {
        return this._sectorNumber;
    }

    get activeEncounter(): Encounter | null {
        return this.encounter;
    }

    /** In the encounter phase (stations included) of a game that has not ended. */
    get isInEncounter(): boolean {
        return this.state.phase === 'encounter' && !this.isEnded;
    }

    /** At a station, an "encounter" whose objective is met on arrival. Crew can view, re-order and sell from their decks here. */
    get isAtStation(): boolean {
        return this.isInEncounter && isStationKind(this.state.encounterKind);
    }

    /** The crew member whose shop is here, at a shop station, or null anywhere else. */
    get shopRole(): CrewRoleName | null {
        return this.isAtStation ? getShopRole(this.state.encounterKind) : null;
    }

    private get isEnded(): boolean {
        return this.state.gameStatus === 'ended';
    }

    /**
     * Begins the first sector. Does nothing once started.
     * If given an encounter to open with, such as a tutorial, that comes first, and leaving it leads to the first sector, which then starts as if it had never happened:
     * it earns nothing, and any damage is repaired. As it puts the crew straight into an encounter, they should be aboard already.
     */
    start(openingEncounterId?: EncounterId): void {
        if (this.state.phase !== null) {
            return;
        }

        if (openingEncounterId !== undefined) {
            this.startEncounter(getDefaultNode(openingEncounterId));
            return;
        }

        this.enterSector(1);
        this.stopCardGeneration();
    }

    /** Picks up a run from where it had got to, in place of `start`. The ships must be as they were then, along with any salvage they're due. Does nothing once started. */
    continueFrom({ sectorNumber, sector, visitedNodeIds, next }: CampaignProgress): void {
        if (this.state.phase !== null) {
            return;
        }

        const { name, introMessage, outroMessage, defeatMessage } = this.themes[sectorNumber - 1];
        const map = this.openSector(sectorNumber, { ...sector, name, introMessage, outroMessage, defeatMessage });
        // It starts at the first of them.
        for (const nodeId of visitedNodeIds.slice(1)) {
            map.moveTo(nodeId);
        }

        this.state.phase = 'map';
        this.stopCardGeneration();

        switch (next) {
            case 'encounter':
                this.startEncounter(map.getNode(map.currentNodeId)!);
                break;
            case 'map':
                this.showMap();
                break;
            case 'outro':
                this.enterOutro();
                break;
        }
    }

    /** Ships are created before the campaign exists, so they start card generation timers that must stop until the first encounter. */
    private stopCardGeneration(): void {
        for (const ship of getPlayerShips(this.state)) {
            ship.updateCardGeneration();
        }
    }

    private noteProgress(next: CampaignStep): void {
        const { sector, sectorNumber } = this;
        const { map } = this.state;
        if (sector && map) {
            const { id, nodes, startNodeId, bossNodeId } = sector;
            this.progressed.triggerListeners({ sectorNumber, sector: { id, nodes, startNodeId, bossNodeId }, visitedNodeIds: [...map.visitedNodeIds], next });
        }
    }

    tick(deltaTime: number): void {
        if (!this.isInEncounter || !this.encounter) {
            return;
        }

        this.encounter.update(deltaTime);
    }

    /** Tactical answers what's being asked over comms, by picking one of its options. */
    answerPrompt(optionId: string): boolean {
        if (!this.isInEncounter || !this.encounter || typeof optionId !== 'string') {
            return false;
        }

        return this.encounter.answerPrompt(optionId);
    }

    onObjectRemoved(object: GameObject, reason: RemovalReason): void {
        if (this.tearingDown || this.state.phase === null || this.isEnded) {
            return;
        }

        if (object instanceof PlayerShip) {
            if (getPlayerShips(this.state).length === 0) {
                this.finish('defeat');
            } else if (this.playerShipsInEncounter.delete(object)) {
                // The rest may have already warped away.
                this.leaveIfAllDeparted();
            }

            return;
        }

        if (this.state.phase === 'encounter' && this.encounter) {
            this.encounter.objectRemoved(object, reason);
        }
    }

    /** Tactical acknowledges the sector intro or outro message. After the intro, the ship docks at the sector's start station, then goes on to the map. */
    dismissMessage(): boolean {
        const { phase } = this.state;
        if (this.isEnded || (phase !== 'sectorIntro' && phase !== 'sectorOutro')) {
            return false;
        }

        if (phase === 'sectorIntro') {
            return this.dockAtStart();
        }

        if (this.sectorNumber < this.themes.length) {
            this.enterSector(this.sectorNumber + 1);
        } else {
            this.finish('victory');
        }

        return true;
    }

    /**
     * Helm picks the next node (by playing a route card); the first valid selection is final for every crew.
     * Not while any crew still has salvage to settle, though.
     */
    selectRoute(_ship: PlayerShip, nodeId: string): boolean {
        const map = this.state.map;
        if (this.state.phase !== 'map' || this.isEnded || !map || !this.sector || getPlayerShips(this.state).some(ship => ship.hasUnsettledRewards)) {
            return false;
        }

        if (!map.availableNodeIds.includes(nodeId)) {
            return false;
        }

        const node = this.sector.nodes.find(candidate => candidate.id === nodeId);
        if (!node) {
            return false;
        }

        return this.state.changeScene('travel', () => {
            if (!this.isEnded) {
                map.moveTo(nodeId);
                this.happened.triggerListeners({ type: 'routeChosen', node });
                this.noteProgress('encounter');
                this.startEncounter(node);
            }
        });
    }

    /** The running encounter is over, with its objective met or failed, so the player ships are free to leave it. */
    private get isEncounterOver(): boolean {
        return this.state.encounter?.outcome != null;
    }

    /**
     * Helm plays the Warp Away card, leaving the completed encounter. It ends once every player ship has warped away or been destroyed.
     * A ship can't leave while its crew still has salvage or outfitting to settle.
     */
    warpAway(ship: Ship): boolean {
        if (!this.isInEncounter || !this.isEncounterOver || !(ship instanceof PlayerShip) || !this.playerShipsInEncounter.has(ship) || ship.hasUnsettledRewards) {
            return false;
        }

        this.playerShipsInEncounter.delete(ship);
        ship.hasWarpedAway = true;

        // There's no space view to show it in at a station.
        if (!this.isAtStation) {
            ship.showWarpAway();
        }

        this.leaveIfAllDeparted();
        return true;
    }

    /** Ends the completed encounter once no player ship remains in it, moving on to the map, or the outro after the boss, or the first sector after an opening encounter. */
    private leaveIfAllDeparted(): void {
        if (this.playerShipsInEncounter.size > 0 || !this.isInEncounter || !this.isEncounterOver) {
            return;
        }

        const node = this.encounter!.node;

        this.state.changeScene('travel', () => {
            if (this.isEnded) {
                return;
            }

            this.teardownEncounter('warpedAway');

            if (!this.sector) {
                for (const ship of getPlayerShips(this.state)) {
                    ship.fullyRepair();
                }

                this.enterSector(1);
            } else if (!this.state.map || node.id === this.state.map.bossNodeId) {
                this.noteProgress('outro');
                this.enterOutro();
            } else {
                // Before any salvage is offered, so that it's offered again.
                this.noteProgress('map');
                this.showMap();
            }
        });
    }

    /** Dev tools: abandon whatever is running and start the given encounter standalone with repaired ships, in its elite form if asked for and it has one. */
    devLoadEncounter(encounterId: EncounterId, elite = false): boolean {
        if (this.state.phase === null || this.isEnded || !hasEncounter(encounterId)) {
            return false;
        }

        this.teardownEncounter('abandoned');

        for (const ship of getPlayerShips(this.state)) {
            ship.fullyRepair();
        }

        this.state.message = null;
        this.startEncounter(getDefaultNode(encounterId, elite === true), true);
        return true;
    }

    /** Begins the given sector, counting from 1. */
    private enterSector(sectorNumber: number): void {
        const sector = generateSector(this.state.random, this.themes[sectorNumber - 1], sectorNumber);
        this.openSector(sectorNumber, sector);

        this.state.message = new SectorMessageState({ kind: 'intro', title: sector.name, text: sector.introMessage });
        this.state.phase = 'sectorIntro';
    }

    /** Puts the crew at the start of the given sector. */
    private openSector(sectorNumber: number, sector: SectorInfo): SectorMapState {
        this._sectorNumber = sectorNumber;
        this.sector = sector;

        const map = new SectorMapState(sector, sectorNumber, this.themes.length);
        this.state.map = map;
        this.state.encounter = null;

        this.happened.triggerListeners({ type: 'sectorEntered', sectorNumber, name: sector.name });
        return map;
    }

    /** Every sector starts at an outfitting station, where the crew gains new cards before setting off (see `offerOutfitting`). */
    private dockAtStart(): boolean {
        const start = this.sector!.nodes.find(node => node.id === this.state.map!.startNodeId)!;

        return this.state.changeScene('travel', () => {
            if (!this.isEnded) {
                // Kept until now, so the viewscreen still shows it while fading out.
                this.state.message = null;
                this.noteProgress('encounter');
                this.startEncounter(start);
            }
        });
    }

    private enterOutro(): void {
        const sector = this.sector!;
        this.state.message = new SectorMessageState({ kind: 'outro', title: sector.name, text: sector.outroMessage });
        this.state.phase = 'sectorOutro';
    }

    private finish(outcome: GameOutcome): void {
        // Whichever encounter the last ship was lost in. There isn't one after a victory, as the boss has already been left.
        this.noteEncounterLeft('lost');
        this.clearEncounterState();
        this.state.message = outcome === 'defeat' && this.sector
            ? new SectorMessageState({ kind: 'defeat', title: this.sector.name, text: this.sector.defeatMessage })
            : null;
        this.state.outcome = outcome;
        this.state.gameStatus = 'ended';

        this.economy.clearAll(getPlayerShips(this.state));
        this.happened.triggerListeners({ type: 'ended', outcome });
    }

    /**
     * The map shows what the available nodes hold on science's long range sensors, and gives each helm a route card per node,
     * once any salvage from the fight they've just left is settled.
     * Hands are already empty here (see `teardownEncounter`), and no cards are drawn until the next encounter because game time stops.
     */
    private showMap(): void {
        this.state.phase = 'map';
        const nodes = this.getAvailableNodes();
        this.happened.triggerListeners({ type: 'routesOffered', nodes });

        for (const ship of getPlayerShips(this.state)) {
            ship.scienceState.setDestinations(nodes);
            this.economy.offerSalvage(ship);
            this.offerRoutes(ship);
        }
    }

    private getAvailableNodes(): SectorNodeInfo[] {
        const map = this.state.map;
        return map && this.sector
            ? this.sector.nodes.filter(node => map.availableNodeIds.includes(node.id))
            : [];
    }

    /** Gives the ship's helm a route card per available node, on the map, once the crew has settled any salvage. Until then, helm has none. */
    private offerRoutes(ship: PlayerShip): void {
        if (this.state.phase !== 'map') {
            return;
        }

        ship.helmState.setNonEncounterCards(ship.hasUnsettledRewards ? [] : createRouteCards(ship, this.getAvailableNodes()));
    }

    private startEncounter(node: SectorNodeInfo, standalone = false): void {
        // Nothing is simulated at a station, so hands aren't dealt: every card stays in the deck, for the deck view.
        const atStation = isStationKind(node.kind);
        const { holdsCards } = getEncounterDefinition(node.encounterId);

        for (const ship of getPlayerShips(this.state)) {
            ship.hasWarpedAway = false;
            ship.helmState.setNonEncounterCards([]);
            ship.scienceState.setDestinations([]);

            if (!atStation) {
                ship.startEncounter(holdsCards);
            }
            ship.setMotion(new MotionKeyframe(
                this.state.currentTime,
                playerStartPosition.x,
                playerStartPosition.y,
                playerStartPosition.angle
            ));

            this.playerShipsInEncounter.add(ship);
        }

        this.encounter = createEncounter(this.state, node);
        this.state.phase = 'encounter';
        this.happened.triggerListeners({ type: 'encounterStarted', encounter: this.encounter, standalone });

        this.economy.dropSalvage(getPlayerShips(this.state));

        // Before starting, as a station completes immediately, and the ship can't leave until the crew has chosen their cards.
        if (node.kind === 'outfitting') {
            for (const ship of this.playerShipsInEncounter) {
                this.economy.offerOutfitting(ship);
            }
        }

        const { node: encounterNode } = this.encounter;
        const summary = new EncounterSummaryState(encounterNode.encounterId, encounterNode.name);
        summary.environment = encounterNode.environment;
        summary.objective = encounterNode.objective ? encounterNode.objective : undefined;
        this.state.encounter = summary;
        this.state.encounterKind = encounterNode.kind;
        this.state.encounterId = encounterNode.encounterId;
        this.state.objective = encounterNode.objective ? new ObjectiveState(encounterNode.objective) : null;

        // Subscribe before starting, as an encounter may complete immediately.
        const encounter = this.encounter;
        this.encounter.onComplete.addListener('campaign', () => {
            if (this.sector) {
                this.economy.awardAntimatter(encounter, this.playerShipsInEncounter);
            }
            this.happened.triggerListeners({ type: 'encounterDecided', encounter });
            this.concludeEncounter();
        });
        if (this.state.devAutoWin) {
            this.encounter.startComplete();
        } else {
            this.encounter.start();
        }
        summary.objectiveEndTime = this.encounter.objectiveEndTime;

        // A station stocks its shop and makes its deliveries as it starts.
        if (atStation) {
            for (const ship of this.playerShipsInEncounter) {
                this.economy.noteStationCards(ship);
            }
        }
    }

    /**
     * Once the objective is met or failed, every helm gets an expendable Warp Away card in its hand: leaving is how either one ends.
     * A fight whose objective was met offers salvage once the ship reaches the map, unless it came before the first sector. Stations are complete on arrival.
     */
    private concludeEncounter(): void {
        if (!this.state.encounter || !this.encounter || this.isEncounterOver) {
            return;
        }

        this.state.encounter.outcome = this.encounter.outcome;
        this.state.encounterOutcome = this.encounter.outcome;
        if (this.sector) {
            this.economy.noteSalvage(this.encounter, this.playerShipsInEncounter);
        }

        for (const ship of this.playerShipsInEncounter) {
            this.offerWarpAway(ship);
        }
    }

    /**
     * Keeps the ship's way onward in step with whether its crew has anything left to settle (see `PlayerShip.hasUnsettledRewards`),
     * after they gain or sell a card or make a choice: the route cards on the map, or helm's Warp Away card once an encounter is over.
     * So a card that takes a deck over its cap takes the Warp Away card back until that crew member has sold enough cards.
     */
    private updateDeparture(ship: PlayerShip): void {
        if (this.state.phase === 'map') {
            this.offerRoutes(ship);
            return;
        }

        const warpCard = ship.helmState.hand.find(card => card.type === 'warpAway');
        if (ship.hasUnsettledRewards && warpCard) {
            ship.helmState.removeCard(warpCard.id);
        } else {
            this.offerWarpAway(ship);
        }
    }

    /**
     * Gives the ship's helm an expendable Warp Away card, if the encounter is over and they don't already have one.
     * Not until the crew has settled any outfitting choice, or sold any cards over their deck's cap, though.
     */
    private offerWarpAway(ship: PlayerShip): void {
        if (!this.isEncounterOver || !this.playerShipsInEncounter.has(ship) || ship.hasUnsettledRewards || ship.helmState.hand.some(card => card.type === 'warpAway')) {
            return;
        }

        ship.helmState.addCardToHand(new CardState(ship.getCardId(), 'warpAway'));
    }

    /** Forgets everything about the encounter that was running, on the server and on every screen. */
    private clearEncounterState(): void {
        this.encounter = null;
        this.state.encounter = null;
        this.state.encounterKind = null;
        this.state.encounterId = null;
        this.state.objective = null;
        this.state.encounterOutcome = null;
        this.state.musicProgress = 0;
        this.state.hail = null;
        this.state.prompt = null;
    }

    private noteEncounterLeft(exit: EncounterExit): void {
        if (this.encounter) {
            this.happened.triggerListeners({ type: 'encounterLeft', encounter: this.encounter, exit });
        }
    }

    /** Ends the running encounter: removes the warp cards and every non-player object, and resets the player ships' card state. */
    private teardownEncounter(exit: EncounterExit): void {
        this.noteEncounterLeft(exit);
        this.encounter?.end();
        this.playerShipsInEncounter.clear();
        this.clearEncounterState();

        this.tearingDown = true;
        try {
            for (const object of [...this.state.objects.values()]) {
                if (!(object instanceof PlayerShip)) {
                    if (object instanceof Ship) {
                        object.scienceState.unsubscribeFromShip();
                    }

                    this.state.remove(object);
                }
            }
        } finally {
            this.tearingDown = false;
        }

        this.state.clearFields();
        this.state.clearDelayed();

        // Nothing relates to anything else from one encounter to the next.
        this.state.factionRegistry.setEncounterFactions([]);

        for (const ship of getPlayerShips(this.state)) {
            ship.cleanupAfterEncounter();
        }
    }
}
