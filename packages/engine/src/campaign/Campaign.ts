import { bundleVotesNeeded } from 'common-data/features/cards/utils/cardRewardCounts';
import { canSellAtStation, getShopRole, isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { canSellFromDeck, cardSellPrice, getAntimatterReward, getOrderPrice, getShopCardPrice } from 'common-data/features/ships/utils/antimatter';
import { getPlayerShips } from 'src/utils/shipQueries';
import { getSynergyCardTypes } from '../cards/cardSynergies';
import { createEncounter, getDefaultNode, hasEncounter } from '../encounters/EncounterRegistry';
import { CardState } from '../state/CardState';
import { EncounterSummaryState } from '../state/EncounterSummaryState';
import { MotionKeyframe } from '../state/MotionKeyframe';
import { ObjectiveState } from '../state/ObjectiveState';
import { PlayerShip } from '../state/PlayerShip';
import { SectorMapState } from '../state/SectorMapState';
import { SectorMessageState } from '../state/SectorMessageState';
import { Ship } from '../state/Ship';
import { createRouteCards } from './campaignCards';
import { createOutfitBundles, createOutfitPicks, createSalvage } from './cardRewards';
import { playerShipSetup } from './playerShipSetup';
import { generateSector } from './SectorGenerator';
import { sectorThemes, type SectorTheme } from './sectorThemes';
import { canOrderFor } from './workOrders';
import type { Encounter } from '../encounters/Encounter';
import type { GameObject } from '../state/GameObject';
import type { Departures, GameState } from '../state/GameState';
import type { CrewSystemState } from '../state/systems/CrewSystemState';
import type { RemovalReason } from '../types/RemovalReason';
import type { OrderPreview } from 'common-data/features/cards/types/OrderPreview';
import type { GameOutcome } from 'common-data/features/sectors/types/GamePhase';
import type { SectorInfo } from 'common-data/features/sectors/types/SectorInfo';
import type { EncounterId, SectorNodeInfo } from 'common-data/features/sectors/types/SectorNodeInfo';

/**
 * Drives the game flow: sector intro -> map -> encounter -> (warp away) -> map ... -> boss -> sector outro -> next sector,
 * ending in victory after the last outro or defeat when every player ship is lost.
 * Methods that act on a player request return whether it was accepted; callers are responsible for checking the sender's role.
 */
export class Campaign implements Departures {
    private sectorIndex = -1;
    private sector: SectorInfo | null = null;
    private encounter: Encounter | null = null;
    private playerShipsInEncounter = new Set<PlayerShip>();
    /** The player ships that met a fight's objective, and so get salvage once they reach the map, with whether that fight was elite. */
    private salvageDue = new Map<PlayerShip, boolean>();
    private tearingDown = false;

    /** Takes charge of the game on the given state: it's told whenever time passes or an object leaves, and decides when ships can warp away. */
    constructor(
        readonly state: GameState,
        private readonly themes: readonly SectorTheme[] = sectorThemes
    ) {
        state.ticked.addListener('campaign', deltaTime => this.tick(deltaTime));
        state.objectRemoved.addListener('campaign', ({ object, reason }) => this.onObjectRemoved(object, reason));
        state.departures = this;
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

    /** Begins the first sector. Does nothing once started. */
    start(): void {
        if (this.state.phase !== null) {
            return;
        }

        this.enterSector(0);

        // Ships are created before the campaign exists, so they started card generation timers that must stop until the first encounter.
        for (const ship of getPlayerShips(this.state)) {
            ship.updateCardGeneration();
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

        this.state.message = null;

        if (phase === 'sectorIntro') {
            this.dockAtStart();
        } else if (this.sectorIndex + 1 < this.themes.length) {
            this.enterSector(this.sectorIndex + 1);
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

        // There's no space view to show it in at a station.
        if (!this.isAtStation) {
            ship.showWarpAway();
        }

        this.leaveIfAllDeparted();
        return true;
    }

    /** Ends the completed encounter once no player ship remains in it, moving on to the map, or the outro after the boss. */
    private leaveIfAllDeparted(): void {
        if (this.playerShipsInEncounter.size > 0 || !this.isInEncounter || !this.isEncounterOver) {
            return;
        }

        const node = this.encounter!.node;

        this.state.changeScene('travel', () => {
            if (this.isEnded) {
                return;
            }

            this.teardownEncounter();

            if (!this.state.map || node.id === this.state.map.bossNodeId) {
                this.enterOutro();
            } else {
                this.showMap();
            }
        });
    }

    /** A crew member moves one of their deck cards to a new position, at a station. */
    moveDeckCard(_ship: PlayerShip, system: CrewSystemState, cardId: number, toIndex: number): boolean {
        if (!this.isAtStation) {
            return false;
        }

        return system.moveDeckCard(cardId, toIndex);
    }

    /**
     * A crew member sells one of their deck cards for antimatter, at a station other than the first sector's outfitting station (see `canSellAtStation`),
     * unless that would leave their deck too small. A crew member whose deck is over its cap can also sell cards there or on the map, to make room.
     */
    sellDeckCard(ship: PlayerShip, system: CrewSystemState, cardId: number): boolean {
        const canSellHere = (this.isAtStation && canSellAtStation(this.state.encounterKind, this.sectorIndex))
            || (system.excessDeckCards > 0 && (this.isAtStation || this.state.phase === 'map'));
        if (!canSellHere || !canSellFromDeck(system.deck.length)) {
            return false;
        }

        if (!system.removeDeckCard(cardId)) {
            return false;
        }

        ship.addAntimatter(cardSellPrice);
        this.updateDeparture(ship);
        return true;
    }

    /** A crew member buys a card from their shop, at a shop station for their role. It goes to the bottom of their deck. */
    buyShopCard(ship: PlayerShip, system: CrewSystemState, cardId: number): boolean {
        const shopCard = system.shopCards.find(card => card.id === cardId);
        if (this.shopRole !== system.system || !shopCard || !ship.trySpendAntimatter(getShopCardPrice(shopCard.type))) {
            return false;
        }

        system.addDeckCard(system.takeShopCard(cardId)!);
        this.updateDeparture(ship);
        return true;
    }

    /**
     * A crew member looks at what a work order for one of their deck cards could deliver, before placing it.
     * Only allowed where they could place it: at a shop station for another crew member. Returns null otherwise.
     */
    previewOrder(ship: PlayerShip, system: CrewSystemState, specCardId: number): OrderPreview | null {
        const spec = this.findOrderSpec(system, specCardId);
        if (!spec) {
            return null;
        }

        const owned = new Set(system.deck.map(card => card.type));
        const seen = new Set(ship.seenCardTypes);

        return {
            specCardId,
            cards: getSynergyCardTypes(spec.type).map(type => ({ type: seen.has(type) ? type : null, owned: owned.has(type) })),
        };
    }

    /**
     * A crew member pays to place a work order for one of their deck cards, at a shop station for another crew member.
     * The spec card stays in their deck, and they choose one of the matching cards delivered at the next station (see `StationEncounter`).
     * Each crew member can only have one pending order, and each order from the same ship costs more than the last (see `getOrderPrice`).
     */
    placeOrder(ship: PlayerShip, system: CrewSystemState, specCardId: number): boolean {
        const spec = this.findOrderSpec(system, specCardId);
        if (!spec || system.pendingOrder !== null || !canOrderFor(spec.type) || !ship.trySpendAntimatter(getOrderPrice(ship.ordersPlaced))) {
            return false;
        }

        ship.ordersPlaced++;
        system.placeOrder(spec.type);
        return true;
    }

    /** A deck card that the crew member could place a work order for here, or null if they can't place orders, or it isn't in their deck. */
    private findOrderSpec(system: CrewSystemState, specCardId: number): CardState | null {
        if (this.shopRole === null || this.shopRole === system.system) {
            return null;
        }

        return system.deck.find(card => card.id === specCardId) ?? null;
    }

    /** A crew member takes one of the cards delivered by their work order, for free, at a station. It goes to the bottom of their deck, and the rest are discarded. */
    takeDelivery(ship: PlayerShip, system: CrewSystemState, cardId: number): boolean {
        if (!this.isAtStation) {
            return false;
        }

        const card = system.takeDeliveryCard(cardId);
        if (!card) {
            return false;
        }

        system.addDeckCard(card);
        this.updateDeparture(ship);
        return true;
    }

    /**
     * The crew member choosing salvage takes one of the salvaged cards for the crew member it's for, who then chooses the next salvage.
     * Once the salvage is settled, helm gets the route cards.
     */
    takeSalvage(ship: PlayerShip, chooser: CrewRoleName, cardId: number): boolean {
        const offer = ship.salvage.find(candidate => candidate.card.id === cardId);
        if (this.state.phase !== 'map' || !offer || ship.salvageChooser !== chooser) {
            return false;
        }

        const { role, card } = offer;
        ship.clearSalvage();
        ship.lastSalvageRecipient = role;
        // A fresh card, rather than one that was part of the salvage, which is no longer synced.
        ship.getCrewSystem(role).addDeckCard(new CardState(card.id, card.type));
        this.updateDeparture(ship);
        return true;
    }

    /** The crew member choosing salvage scraps all of it, for the antimatter one card would sell for. Nobody gained a card, so they choose the next salvage too. */
    scrapSalvage(ship: PlayerShip, chooser: CrewRoleName): boolean {
        if (this.state.phase !== 'map' || ship.salvage.length === 0 || ship.salvageChooser !== chooser) {
            return false;
        }

        ship.clearSalvage();
        ship.lastSalvageRecipient = chooser;
        ship.addAntimatter(cardSellPrice);
        this.updateDeparture(ship);
        return true;
    }

    /** A crew member takes one of the cards offered to them at the first sector's outfitting station. The rest are discarded. */
    takeOutfitCard(ship: PlayerShip, role: CrewRoleName, cardId: number): boolean {
        if (!this.isAtStation) {
            return false;
        }

        const card = ship.takeOutfitPick(role, cardId);
        if (!card) {
            return false;
        }

        ship.getCrewSystem(role).addDeckCard(card);
        this.updateDeparture(ship);
        return true;
    }

    /**
     * A crew member votes for one of the bundles offered at an outfitting station, replacing any earlier vote.
     * Once enough crew vote for the same bundle (see `bundleVotesNeeded`), each crew member gains its card for them.
     */
    voteBundle(ship: PlayerShip, role: CrewRoleName, bundleIndex: number): boolean {
        if (!this.isAtStation || !Number.isInteger(bundleIndex) || bundleIndex < 0 || bundleIndex >= ship.outfitBundles.length) {
            return false;
        }

        ship.bundleVotes.set(role, bundleIndex);

        const votes = [...ship.bundleVotes.values()].filter(vote => vote === bundleIndex).length;
        if (votes >= bundleVotesNeeded) {
            // Fresh cards, rather than ones that were part of the bundle, which is no longer synced.
            const cards = ship.outfitBundles[bundleIndex].cards.map(offer => ({ role: offer.role, card: new CardState(offer.card.id, offer.card.type) }));
            ship.clearOutfitBundles();

            for (const { role: recipient, card } of cards) {
                ship.getCrewSystem(recipient).addDeckCard(card);
            }

            this.updateDeparture(ship);
        }

        return true;
    }

    /** Dev tools: abandon whatever is running and start the given encounter standalone with repaired ships, in its elite form if asked for and it has one. */
    devLoadEncounter(encounterId: EncounterId, elite = false): boolean {
        if (this.state.phase === null || this.isEnded || !hasEncounter(encounterId)) {
            return false;
        }

        this.teardownEncounter();

        for (const ship of getPlayerShips(this.state)) {
            ship.fullyRepair();
        }

        this.state.message = null;
        this.startEncounter(getDefaultNode(encounterId, elite === true));
        return true;
    }

    private enterSector(index: number): void {
        const theme = this.themes[index];
        this.sectorIndex = index;
        this.sector = generateSector(this.state.random, theme, index);

        this.state.map = new SectorMapState(this.sector, index, this.themes.length);
        this.state.message = new SectorMessageState({ kind: 'intro', title: this.sector.name, text: this.sector.introMessage });
        this.state.encounter = null;
        this.state.phase = 'sectorIntro';
    }

    /** Every sector starts at an outfitting station, where the crew gains new cards before setting off (see `offerOutfitting`). */
    private dockAtStart(): void {
        const start = this.sector!.nodes.find(node => node.id === this.state.map!.startNodeId)!;

        this.state.changeScene('travel', () => {
            if (!this.isEnded) {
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
        this.clearEncounterState();
        this.state.message = outcome === 'defeat' && this.sector
            ? new SectorMessageState({ kind: 'defeat', title: this.sector.name, text: this.sector.defeatMessage })
            : null;
        this.state.outcome = outcome;
        this.state.gameStatus = 'ended';

        this.salvageDue.clear();

        for (const ship of getPlayerShips(this.state)) {
            ship.clearSalvage();
            ship.clearOutfitBundles();
            ship.clearOutfitPicks();

            for (const role of crewRoleNames) {
                ship.getCrewSystem(role).pendingOrder = null;
            }
        }
    }

    /**
     * The map shows what the available nodes hold on science's long range sensors, and gives each helm a route card per node,
     * once any salvage from the fight they've just left is settled.
     * Hands are already empty here (see `teardownEncounter`), and no cards are drawn until the next encounter because game time stops.
     */
    private showMap(): void {
        this.state.phase = 'map';
        const nodes = this.getAvailableNodes();

        for (const ship of getPlayerShips(this.state)) {
            ship.scienceState.setDestinations(nodes);
            this.offerSalvage(ship);
            this.offerRoutes(ship);
        }

        this.salvageDue.clear();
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

    private startEncounter(node: SectorNodeInfo): void {
        // Nothing is simulated at a station, so hands aren't dealt: every card stays in the deck, for the deck view.
        const atStation = isStationKind(node.kind);

        for (const ship of getPlayerShips(this.state)) {
            ship.helmState.setNonEncounterCards([]);
            ship.scienceState.setDestinations([]);

            if (!atStation) {
                ship.startEncounter();
            }
            ship.setMotion(new MotionKeyframe(
                this.state.currentTime,
                playerShipSetup.position.x,
                playerShipSetup.position.y,
                playerShipSetup.position.angle
            ));

            this.playerShipsInEncounter.add(ship);
        }

        this.encounter = createEncounter(this.state, node);
        this.state.phase = 'encounter';

        // Only dev tools can start an encounter with salvage unsettled, and then it's lost.
        this.salvageDue.clear();
        for (const ship of getPlayerShips(this.state)) {
            ship.clearSalvage();
        }

        // Before starting, as a station completes immediately, and the ship can't leave until the crew has chosen their cards.
        if (node.kind === 'outfitting') {
            for (const ship of this.playerShipsInEncounter) {
                this.offerOutfitting(ship);
            }
        }

        const { node: encounterNode } = this.encounter;
        const summary = new EncounterSummaryState(encounterNode.encounterId, encounterNode.name);
        summary.environment = encounterNode.environment;
        summary.objective = encounterNode.objective ? encounterNode.objective : undefined;
        this.state.encounter = summary;
        this.state.encounterKind = encounterNode.kind;
        this.state.objective = encounterNode.objective ? new ObjectiveState(encounterNode.objective) : null;

        // Subscribe before starting, as an encounter may complete immediately.
        this.encounter.onComplete.addListener('campaign', () => {
            this.awardAntimatter();
            this.concludeEncounter();
        });
        if (this.state.devAutoWin) {
            this.encounter.startComplete();
        } else {
            this.encounter.start();
        }
        summary.objectiveEndTime = this.encounter.objectiveEndTime;
    }

    /**
     * At the first sector's outfitting station, each crew member chooses one of a few cards for themselves.
     * After that, the crew chooses one of a few bundles together, each holding a card for every crew member.
     */
    private offerOutfitting(ship: PlayerShip): void {
        if (this.sectorIndex <= 0) {
            for (const role of crewRoleNames) {
                ship.offerOutfitPicks(role, createOutfitPicks(this.state.random, ship, role));
            }
        } else {
            ship.offerOutfitBundles(createOutfitBundles(this.state.random, ship));
        }
    }

    /** Each player ship still in a fight when its objective is met gets salvage once it reaches the map (see `offerSalvage`). */
    private noteSalvage(): void {
        const node = this.encounter?.node;
        if (this.encounter?.outcome !== 'success' || node?.kind !== 'combat') {
            return;
        }

        for (const ship of this.playerShipsInEncounter) {
            this.salvageDue.set(ship, node.elite === true);
        }
    }

    /**
     * A player ship that met a fight's objective reaches the map with what it tractored in at the end: a card for each crew member
     * but the one who received the last salvage, who chooses which one the ship takes. The first salvage of the game is chosen by a random crew member.
     */
    private offerSalvage(ship: PlayerShip): void {
        const elite = this.salvageDue.get(ship);
        if (elite === undefined) {
            return;
        }

        const chooser = ship.lastSalvageRecipient ?? this.state.random.pick(crewRoleNames);
        ship.offerSalvage(chooser, createSalvage(this.state.random, ship, chooser, elite));
    }

    /**
     * Each player ship still in an encounter whose objective was met earns antimatter, according to the kind of node it was (see `antimatterRewards`),
     * scaled by its score if it grades its outcome. A failed objective earns nothing.
     */
    private awardAntimatter(): void {
        if (this.encounter?.outcome !== 'success') {
            return;
        }

        const reward = Math.round(getAntimatterReward(this.encounter.node) * this.encounter.score);

        for (const ship of this.playerShipsInEncounter) {
            ship.addAntimatter(reward);
        }
    }

    /**
     * Once the objective is met or failed, every helm gets an expendable Warp Away card in its hand: leaving is how either one ends.
     * A fight whose objective was met offers salvage once the ship reaches the map. Stations are complete on arrival.
     */
    private concludeEncounter(): void {
        if (!this.state.encounter || !this.encounter || this.isEncounterOver) {
            return;
        }

        this.state.encounter.outcome = this.encounter.outcome;
        this.state.encounterOutcome = this.encounter.outcome;
        this.noteSalvage();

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
        this.state.objective = null;
        this.state.encounterOutcome = null;
        this.state.hail = null;
        this.state.prompt = null;
    }

    /** Ends the running encounter: removes the warp cards and every non-player object, and resets the player ships' card state. */
    private teardownEncounter(): void {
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

        // Nothing relates to anything else from one encounter to the next.
        this.state.factionRegistry.setEncounterFactions([]);

        for (const ship of getPlayerShips(this.state)) {
            ship.cleanupAfterEncounter();
        }
    }
}
