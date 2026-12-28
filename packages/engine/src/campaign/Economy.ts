import { bundleVotesNeeded } from 'common-data/features/cards/utils/cardRewardCounts';
import { canSellAtStation } from 'common-data/features/sectors/utils/isStationKind';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { canSellFromDeck, cardSellPrice, getAntimatterReward, getOrderPrice, getShopCardPrice } from 'common-data/features/ships/utils/antimatter';
import { ListenableEvent } from 'src/classes/ListenableEvent';
import { getSynergyCardTypes } from '../cards/cardSynergies';
import { CardState } from '../state/CardState';
import { createOutfitBundles, createOutfitPicks, createSalvage } from './cardRewards';
import { canOrderFor } from './workOrders';
import type { CardChoice, CardOffer, OfferedCard, OfferKind } from './CampaignEvent';
import type { Encounter } from '../encounters/Encounter';
import type { GameState } from '../state/GameState';
import type { PlayerShip } from '../state/PlayerShip';
import type { CrewSystemState } from '../state/systems/CrewSystemState';
import type { OrderPreview } from 'common-data/features/cards/types/OrderPreview';

/** Where the crew is in the campaign, as far as what they can do with their decks and antimatter goes. */
export interface EconomyContext {
    /** At a station, an "encounter" whose objective is met on arrival. */
    readonly isAtStation: boolean;
    /** The crew member whose shop is here, at a shop station, or null anywhere else. */
    readonly shopRole: CrewRoleName | null;
    /** Which sector the crew is in, counting from 1, or 0 before the first. */
    readonly sectorNumber: number;
}

/** The kinds of fight that salvage can come from, which decide how good it is. */
export const salvageKinds = ['standard', 'elite'] as const;

export type SalvageDue = typeof salvageKinds[number];

/**
 * Everything the crew does with their decks and antimatter, between the fights: the salvage they win, the cards they're offered at outfitting stations,
 * the shops, work orders and deliveries at other stations, and selling cards. The campaign says when each is offered (see `Campaign`).
 * Methods that act on a player request return whether it was accepted; callers are responsible for checking the sender's role.
 */
export class Economy {
    /** The player ships that met a fight's objective, and so get salvage once they reach the map, with what kind of fight it was. */
    private readonly salvageDue = new Map<PlayerShip, SalvageDue>();

    /**
     * Fired whenever a crew gains or sells a card, or makes a choice, with their ship.
     * Whether they still have anything to settle before they can move on (see `PlayerShip.hasUnsettledRewards`) may have changed.
     */
    readonly rewardsChanged = new ListenableEvent<PlayerShip>();

    /** Fired whenever a crew, or one of them, is given cards to choose from. Nothing more is said about any they leave behind. */
    readonly offered = new ListenableEvent<CardOffer>();

    /** Fired whenever a card or bundle is taken from an offer, or it's scrapped. A shop can have several taken, one at a time. */
    readonly taken = new ListenableEvent<CardChoice>();

    constructor(
        private readonly state: GameState,
        private readonly context: EconomyContext
    ) {}

    /** A crew member moves one of their deck cards to a new position, at a station. */
    moveDeckCard(_ship: PlayerShip, system: CrewSystemState, cardId: number, toIndex: number): boolean {
        if (!this.context.isAtStation) {
            return false;
        }

        return system.moveDeckCard(cardId, toIndex);
    }

    /**
     * A crew member sells one of their deck cards for antimatter, at a station other than the first sector's outfitting station (see `canSellAtStation`),
     * unless that would leave their deck too small. A crew member whose deck is over its cap can also sell cards there or on the map, to make room.
     */
    sellDeckCard(ship: PlayerShip, system: CrewSystemState, cardId: number): boolean {
        const { isAtStation, sectorNumber } = this.context;
        const canSellHere = (isAtStation && canSellAtStation(this.state.encounterKind, sectorNumber))
            || (system.excessDeckCards > 0 && (isAtStation || this.state.phase === 'map'));
        if (!canSellHere || !canSellFromDeck(system.deck.length)) {
            return false;
        }

        if (!system.removeDeckCard(cardId)) {
            return false;
        }

        ship.addAntimatter(cardSellPrice);
        this.rewardsChanged.triggerListeners(ship);
        return true;
    }

    /** A crew member buys a card from their shop, at a shop station for their role. It goes to the bottom of their deck. */
    buyShopCard(ship: PlayerShip, system: CrewSystemState, cardId: number): boolean {
        const shopCard = system.shopCards.find(card => card.id === cardId);
        const { shopRole } = this.context;
        if (shopRole === null || shopRole !== system.system || !shopCard || !ship.trySpendAntimatter(getShopCardPrice(shopCard.type))) {
            return false;
        }

        system.addDeckCard(system.takeShopCard(cardId)!);
        this.taken.triggerListeners({ ship, kind: 'shop', chooser: shopRole, cards: [{ role: shopRole, type: shopCard.type }] });
        this.rewardsChanged.triggerListeners(ship);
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
        const { shopRole } = this.context;
        if (shopRole === null || shopRole === system.system) {
            return null;
        }

        return system.deck.find(card => card.id === specCardId) ?? null;
    }

    /** A crew member takes one of the cards delivered by their work order, for free, at a station. It goes to the bottom of their deck, and the rest are discarded. */
    takeDelivery(ship: PlayerShip, system: CrewSystemState, cardId: number): boolean {
        if (!this.context.isAtStation) {
            return false;
        }

        const card = system.takeDeliveryCard(cardId);
        if (!card) {
            return false;
        }

        system.addDeckCard(card);
        const role = system.system as CrewRoleName;
        this.taken.triggerListeners({ ship, kind: 'delivery', chooser: role, cards: [{ role, type: card.type }] });
        this.rewardsChanged.triggerListeners(ship);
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
        this.taken.triggerListeners({ ship, kind: 'salvage', chooser, cards: [{ role, type: card.type }] });
        this.rewardsChanged.triggerListeners(ship);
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
        this.taken.triggerListeners({ ship, kind: 'salvage', chooser, cards: [] });
        this.rewardsChanged.triggerListeners(ship);
        return true;
    }

    /** A crew member takes one of the cards offered to them at the first sector's outfitting station. The rest are discarded. */
    takeOutfitCard(ship: PlayerShip, role: CrewRoleName, cardId: number): boolean {
        if (!this.context.isAtStation) {
            return false;
        }

        const card = ship.takeOutfitPick(role, cardId);
        if (!card) {
            return false;
        }

        ship.getCrewSystem(role).addDeckCard(card);
        this.taken.triggerListeners({ ship, kind: 'outfitting', chooser: role, cards: [{ role, type: card.type }] });
        this.rewardsChanged.triggerListeners(ship);
        return true;
    }

    /**
     * A crew member votes for one of the bundles offered at an outfitting station, replacing any earlier vote.
     * Once enough crew vote for the same bundle (see `bundleVotesNeeded`), each crew member gains its card for them.
     */
    voteBundle(ship: PlayerShip, role: CrewRoleName, bundleIndex: number): boolean {
        if (!this.context.isAtStation || !Number.isInteger(bundleIndex) || bundleIndex < 0 || bundleIndex >= ship.outfitBundles.length) {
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

            this.taken.triggerListeners({ ship, kind: 'bundle', chooser: null, cards: cards.map(({ role: recipient, card }) => ({ role: recipient, type: card.type })) });

            this.rewardsChanged.triggerListeners(ship);
        }

        return true;
    }

    /**
     * At the first sector's outfitting station, each crew member chooses one of a few cards for themselves.
     * After that, the crew chooses one of a few bundles together, each holding a card for every crew member.
     */
    offerOutfitting(ship: PlayerShip): void {
        if (this.context.sectorNumber <= 1) {
            for (const role of crewRoleNames) {
                const picks = createOutfitPicks(this.state.random, ship, role);
                ship.offerOutfitPicks(role, picks);
                this.noteOffer(ship, 'outfitting', role, picks.map(({ type }) => [{ role, type }]));
            }
        } else {
            const bundles = createOutfitBundles(this.state.random, ship);
            ship.offerOutfitBundles(bundles);
            this.noteOffer(ship, 'bundle', null, bundles.map(bundle => bundle.cards.map(({ role, card }) => ({ role, type: card.type }))));
        }
    }

    /** Says what a station has for each crew member, once it has stocked its shop and delivered any work orders. */
    noteStationCards(ship: PlayerShip): void {
        for (const role of crewRoleNames) {
            const { shopCards, deliveryCards } = ship.getCrewSystem(role);
            this.noteOffer(ship, 'shop', role, shopCards.map(({ type }) => [{ role, type }]));
            this.noteOffer(ship, 'delivery', role, deliveryCards.map(({ type }) => [{ role, type }]));
        }
    }

    private noteOffer(ship: PlayerShip, kind: OfferKind, chooser: CrewRoleName | null, options: OfferedCard[][]): void {
        if (options.length > 0) {
            this.offered.triggerListeners({ ship, kind, chooser, options });
        }
    }

    /**
     * Each of the given player ships, those still in an encounter whose objective was met, earns antimatter,
     * according to the kind of node it was (see `antimatterRewards`), scaled by its score if it grades its outcome. A failed objective earns nothing.
     */
    awardAntimatter(encounter: Encounter, ships: Iterable<PlayerShip>): void {
        if (encounter.outcome !== 'success') {
            return;
        }

        const reward = Math.round(getAntimatterReward(encounter.node) * encounter.score);

        for (const ship of ships) {
            ship.addAntimatter(reward);
        }
    }

    /** Each of the given player ships, those still in a fight when its objective is met, gets salvage once it reaches the map (see `offerSalvage`). */
    noteSalvage(encounter: Encounter, ships: Iterable<PlayerShip>): void {
        const { node } = encounter;
        if (encounter.outcome !== 'success' || node.kind !== 'combat') {
            return;
        }

        for (const ship of ships) {
            this.oweSalvage(ship, node.elite ? 'elite' : 'standard');
        }
    }

    /** What the ship gets once it reaches the map, if anything. */
    getSalvageDue(ship: PlayerShip): SalvageDue | null {
        return this.salvageDue.get(ship) ?? null;
    }

    oweSalvage(ship: PlayerShip, kind: SalvageDue): void {
        this.salvageDue.set(ship, kind);
    }

    /**
     * A player ship that met a fight's objective reaches the map with what it tractored in at the end: a card for each crew member
     * but the one who received the last salvage, who chooses which one the ship takes. The first salvage of the game is chosen by a random crew member.
     */
    offerSalvage(ship: PlayerShip): void {
        const kind = this.getSalvageDue(ship);
        if (kind === null) {
            return;
        }

        this.salvageDue.delete(ship);
        const chooser = ship.lastSalvageRecipient ?? this.state.random.pick(crewRoleNames);
        const salvage = createSalvage(this.state.random, ship, chooser, kind === 'elite');
        ship.offerSalvage(chooser, salvage);
        this.noteOffer(ship, 'salvage', chooser, salvage.map(({ role, card }) => [{ role, type: card.type }]));
    }

    /** Any salvage that the given ships were due, or were offered and haven't settled, is lost. Only dev tools can start an encounter with salvage unsettled. */
    dropSalvage(ships: Iterable<PlayerShip>): void {
        this.salvageDue.clear();

        for (const ship of ships) {
            ship.clearSalvage();
        }
    }

    /** The game is over, so whatever the given ships were offered or had ordered is gone. */
    clearAll(ships: Iterable<PlayerShip>): void {
        this.salvageDue.clear();

        for (const ship of ships) {
            ship.clearSalvage();
            ship.clearOutfitBundles();
            ship.clearOutfitPicks();

            for (const role of crewRoleNames) {
                ship.getCrewSystem(role).pendingOrder = null;
            }
        }
    }
}
