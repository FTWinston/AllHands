import { ArraySchema, type } from '@colyseus/schema';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { defaultMaxDeckSize } from 'common-data/features/ships/utils/antimatter';
import { SystemSetupInfo, CrewSystemInfo } from 'common-data/features/space/types/GameObjectInfo';
import { EngineCardDefinition } from 'src/cards/EngineCardDefinition';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { InterceptableAction } from 'src/classes/InterceptableAction';
import { canOrderFor } from '../../campaign/workOrders';
import { CardState } from '../CardState';
import { CooldownState } from '../CooldownState';
import { NonEncounterCardState } from '../NonEncounterCardState';
import { SystemState } from './SystemState';
import type { Ship } from '../Ship';
import type { World } from '../World';

export class CrewSystemState extends SystemState implements CrewSystemInfo {
    constructor(setup: SystemSetupInfo, system: ShipSystem, world: World, ship: Ship, scannedSystemIndex: number, initialPowerLevel: number, private getCardId: () => number) {
        super(setup, system, world, ship, initialPowerLevel, getCardId);

        this.scannedSystemIndex = scannedSystemIndex;
        this.maxDeckSize = setup.maxDeckSize ?? defaultMaxDeckSize;
    }

    /** Emitted whenever state that is relevant to a science scan changes. */
    readonly scienceScanDataChanged = new InterceptableAction();

    /** The index of this system, on a scan display of this ship. */
    readonly scannedSystemIndex: number;

    @type(CooldownState) cardGeneration: CooldownState | null = null;

    /**
     * Cards shown instead of this system's display while outside an encounter (route cards on the map).
     * Built by the campaign; they are not card definitions and never enter the deck or hand.
     */
    @type([NonEncounterCardState]) nonEncounterCards = new ArraySchema<NonEncounterCardState>();

    /** Cards on sale to this crew member, at a shop station for their role. Stocked on arrival; bought cards are removed. Cleared on leaving. */
    @type([CardState]) shopCards = new ArraySchema<CardState>();

    /** The type of the deck card this crew member placed a work order for. Delivered at the next station, or cleared when the game ends. */
    @type('string') pendingOrder: CardType | null = null;

    /** Whether this crew member can place a work order here, at a shop station for another crew member. While so, `orderableCardIds` follows the deck. */
    private canPlaceOrders = false;

    /** Ids of the deck cards this crew member could place a work order for, while they can place orders. */
    @type(['number']) orderableCardIds = new ArraySchema<number>();

    /** Cards delivered by this crew member's work order, to choose one of. Cleared once one is taken, or on leaving the station. */
    @type([CardState]) deliveryCards = new ArraySchema<CardState>();

    /**
     * The most cards this system's deck can hold, which also caps its health. A card gained when it's full still goes into the deck,
     * but then this crew member has to sell cards until it's back down to this before the ship can move on (see `excessDeckCards`).
     */
    @type('uint8') readonly maxDeckSize: number;

    override readonly maxHandSize = 5;

    /** The card being played just now, which is still in the hand until it's done what it does. */
    private cardInPlay: CardState | null = null;

    override playCard(cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string): EngineCardDefinition | null {
        this.cardInPlay = this.hand.find(card => card.id === cardId) ?? null;
        try {
            return super.playCard(cardId, cardType, targetType, targetId);
        } finally {
            this.cardInPlay = null;
        }
    }

    /** A card that draws others makes room for one of them, as it's about to leave the hand. */
    protected override hasRoomToDraw(): boolean {
        const isLeaving = this.cardInPlay !== null && this.hand.includes(this.cardInPlay) && !this.returnsToHand(this.cardInPlay);
        return this.hand.length - (isLeaving ? 1 : 0) < this.maxHandSize;
    }

    /** How many cards over `maxDeckSize` the deck (including any cards in the hand) is, which this crew member has to sell before the ship moves on. */
    get excessDeckCards(): number {
        return Math.max(0, this.maxHealth - this.maxDeckSize);
    }

    /** Stocks this crew member's shop with the given cards, replacing any already on offer. */
    stockShop(cards: readonly CardState[]) {
        this.shopCards.clear();
        this.shopCards.push(...cards);
        this.getShip().markCardTypesSeen(cards.map(card => card.type));
    }

    /** Removes a card from the shop, returning it, or null if the shop doesn't offer that card. Doesn't add it to the deck. */
    takeShopCard(cardId: number): CardState | null {
        const index = this.shopCards.findIndex(card => card.id === cardId);
        if (index === -1) {
            return null;
        }

        const [card] = this.shopCards.splice(index, 1);
        return card;
    }

    /** Lets this crew member place work orders for their deck cards, until leaving the station. */
    openOrders() {
        this.canPlaceOrders = true;
        this.updateOrderableCards();
    }

    private updateOrderableCards() {
        this.orderableCardIds.clear();

        if (this.canPlaceOrders) {
            this.orderableCardIds.push(...this.deck.filter(card => canOrderFor(card.type)).map(card => card.id));
        }
    }

    /** Places a work order for the given card type, to be delivered at the next station. */
    placeOrder(type: CardType) {
        this.pendingOrder = type;
    }

    /** Offers the cards delivered by this crew member's work order, which is then no longer pending. */
    deliverOrder(cards: readonly CardState[]) {
        this.pendingOrder = null;
        this.deliveryCards.clear();
        this.deliveryCards.push(...cards);
        this.getShip().markCardTypesSeen(cards.map(card => card.type));
    }

    /** Removes a delivered card, returning it, and discards the rest of the delivery. Returns null if the delivery doesn't include that card. Doesn't add it to the deck. */
    takeDeliveryCard(cardId: number): CardState | null {
        const card = this.deliveryCards.find(card => card.id === cardId) ?? null;

        if (card) {
            this.deliveryCards.clear();
        }

        return card;
    }

    override addDeckCard(card: CardState) {
        super.addDeckCard(card);
        this.updateOrderableCards();
    }

    override removeDeckCard(cardId: number): CardState | null {
        const card = super.removeDeckCard(cardId);
        this.updateOrderableCards();
        return card;
    }

    removeCard(cardId: number): boolean {
        const index = this.hand.findIndex(card => card.id === cardId);
        if (index === -1) {
            return false;
        }

        this.hand.splice(index, 1);
        this.handChanged();
        return true;
    }

    setNonEncounterCards(cards: readonly NonEncounterCardState[]) {
        this.nonEncounterCards.clear();
        this.nonEncounterCards.push(...cards);
    }

    /** Forget the running card generation timer, so the next update starts a fresh one from the current time. */
    resetCardGeneration() {
        this.cardGeneration = null;
    }

    updateCardGeneration() {
        let currentTime = this.getWorld().currentTime;
        let cardDrawTime = this.getShip().reactorState.getDrawTimeForSystemCard(this.system);

        if (cardDrawTime === null) {
            this.cardGeneration = null;
        } else if (this.cardGeneration && this.cardGeneration.endTime > currentTime) {
            this.cardGeneration.rescaleToEnd(currentTime, cardDrawTime);
        } else {
            // Start from the previous completion time (if any) so the counter restarts without a gap.
            this.cardGeneration = new CooldownState(this.cardGeneration?.endTime ?? currentTime, cardDrawTime);
        }
    }

    /**
     * Validate that a hand card can be spent to refill a capacity meter (repair, charge): it must be usable,
     * not priority, and affordable at this system's power level. Does not remove it from the hand.
     */
    protected findCardForCapacity(cardId: number): { card: CardState; cardIndex: number; cost: number; definition: EngineCardDefinition } | null {
        const cardIndex = this.hand.findIndex(card => card.id === cardId);
        if (cardIndex === -1) {
            console.warn('card not found');
            return null;
        }

        const card = this.hand[cardIndex];
        // A priority card is only ever for playing, and one that's unplayable, such as while this system is hacked, can't be used for anything.
        if (card.isDamaged || card.hasTrait('priority') || card.hasTrait('unplayable')) {
            return null;
        }

        const cost = card.getParameter('cost');
        if (this.powerLevel < cost) {
            console.warn('insufficient power to use card');
            return null;
        }

        return { card, cardIndex, cost, definition: getCardDefinition(card.type) };
    }

    /**
     * Add a new card of the given type to the hand, optionally forceably discarding a random card from the hand if it is full.
     * This card is generated (not part of the system's original pool), so it doesn't count towards max health.
     */
    addCard(cardType: CardType, force: boolean = false) {
        if (this.hand.length >= this.maxHandSize) {
            if (force) {
                // Discard a random card from the hand to make room.
                this.discard(1);
            } else {
                return;
            }
        }

        this.addCardToHand(new CardState(this.getCardId(), cardType));
    }

    /**
     * Add a new card of the given type to the hand, generated by the card being played, which is about to leave it.
     * That card is still in the hand as it's played, so there's room for this one even if the hand is full.
     */
    addFollowUpCard(cardType: CardType) {
        this.addCardToHand(new CardState(this.getCardId(), cardType));
    }

    override adjustPowerLevel(adjustment: number) {
        super.adjustPowerLevel(adjustment);

        // Scans show each system's power.
        this.scienceScanDataChanged.invoke();
    }

    override adjustCostOfEveryCard(amount: number) {
        super.adjustCostOfEveryCard(amount);

        // Scans show cards that aren't in the hand, such as the deflector, which don't announce that they've changed.
        this.scienceScanDataChanged.invoke();
    }

    protected override handChanged() {
        // A scan that has read this system's hand shows the cards in it.
        this.scienceScanDataChanged.invoke();
    }

    protected override healthChanged() {
        // Damaging or repairing cards changes those in the hand, which a scan that has read it shows.
        this.scienceScanDataChanged.invoke();
    }

    override cleanupAfterEncounter() {
        this.shopCards.clear();

        // A pending order carries over to the next station, but an uncollected delivery is lost.
        this.canPlaceOrders = false;
        this.orderableCardIds.clear();
        this.deliveryCards.clear();

        super.cleanupAfterEncounter();
    }
}
