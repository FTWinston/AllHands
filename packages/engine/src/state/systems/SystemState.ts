import { ArraySchema, Schema, type } from '@colyseus/schema';
import { ShipTargetRelationship } from 'common-data/features/cards/types/CardDefinition';
import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { isEligibleShipTarget } from 'common-data/features/cards/utils/isEligibleShipTarget';
import { CrewRoleName, isCrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { getDefaultSystemSide, SystemSide } from 'common-data/features/ships/types/SystemSide';
import { LeveledSystemEffectType, NonLeveledSystemEffectType, SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { SystemInfo, SystemSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { EngineCardDefinition, EngineNoTargetCardDefinition, EngineWeaponSlotCardDefinition, EngineScanTargetCardDefinition, EngineWeaponTargetCardDefinition, EngineEnemyTargetCardDefinition, EngineSystemTargetCardDefinition, EngineLocationTargetCardDefinition, EngineShipTargetCardDefinition } from 'src/cards/EngineCardDefinition';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { resolveParameters } from 'src/cards/resolveParameters';
import { InterceptableAction } from 'src/classes/InterceptableAction';
import { InterceptableSetter } from 'src/classes/InterceptableSetter';
import { ListenableEvent } from 'src/classes/ListenableEvent';
import { CardState } from '../CardState';
import { GameObject } from '../GameObject';
import { SensorGhost } from '../SensorGhost';
import { SystemEffect } from './engineer/SystemEffect';
import { SystemSummaryState } from './SystemSummaryState';
import type { Ship } from '../Ship';
import type { World } from '../World';
import type { EngineerSystemTile } from './engineer/EngineerSystemTile';
import type { EffectRemoval } from 'src/effects/EngineSystemEffectDefinition';

export abstract class SystemState extends Schema implements SystemInfo {
    constructor(
        setup: SystemSetupInfo,
        readonly system: ShipSystem,
        protected readonly _world: World,
        protected readonly _ship: Ship,
        initialPowerLevel: number,
        getCardId: () => number
    ) {
        const cards = setup.cards.map(cardType => new CardState(getCardId(), cardType));

        super();

        this.underlyingPowerLevel = this.powerLevel = initialPowerLevel;
        this.maxPowerLevel = setup.maxPowerLevel;

        this.initialHandSize = setup.initialHandSize;
        this.side = setup.side ?? getDefaultSystemSide(system);

        // Every card starts in the deck. Hands are only dealt when an encounter starts (see `dealInitialHand`).
        this.deck = new ArraySchema<CardState>(...cards);
        for (const card of cards) {
            this.holdCard(card);
        }

        this.health = this.maxHealth = this.initializeCardPool(cards);
        this.summary.update(this);
    }

    /** This system's power and health, kept up to date as they change. Player ships sync it to their game client (see `PlayerShip.systemSummaries`). */
    readonly summary = new SystemSummaryState();

    private readonly initialHandSize: number;

    /** Which side of the ship this system is on, if any, which decides where it can be hit from (see `TacticalState.applySystemSubTargets`). */
    readonly side: SystemSide | null;

    /** Draw up to the initial hand size, e.g. at the start of an encounter. */
    dealInitialHand() {
        const missing = this.initialHandSize - this.hand.length;
        if (missing > 0) {
            this.drawFromTop(missing);
        }
    }

    /** How many cards can be held in the hand at once. */
    abstract readonly maxHandSize: number;

    /**
     * Cards available to play for this system.
     */
    @type([CardState]) hand = new ArraySchema<CardState>();

    /**
     * Cards available to be drawn for this system. Cards are drawn from the front, and discarded to the back.
     */
    @type([CardState]) deck = new ArraySchema<CardState>();

    public getLastDrawnCard(): CardState | null {
        return this.lastDrawnCard;
    }

    private lastDrawnCard: CardState | null = null;

    /** The total of every adjustment currently made to the cost of this system's cards (see `adjustCostOfEveryCard`), which cards that arrive meanwhile take on too. */
    private costAdjustment = 0;

    /**
     * Put a card into the hand. Assumes that there is space, and that it's already been removed from wherever it was before. Does not check for duplicates.
     */
    addCardToHand(card: CardState) {
        this.holdCard(card);
        this.hand.push(card);
        this.lastDrawnCard = card;

        const cardDefinition = getCardDefinition(card.type);
        cardDefinition.draw?.(this._world, this._ship, card);

        this._ship.markCardTypesSeen([card.type]);
        this.cardAddedToHand.triggerListeners(card);
        this.handChanged();
    }

    /**
     * Put one of this system's own cards back into the hand, such as from a slot. It hasn't been drawn, so nothing that happens on drawing a card does,
     * but anything that affects the cards added to the hand affects this one.
     */
    protected returnCardToHand(card: CardState) {
        this.hand.push(card);
        this.cardAddedToHand.triggerListeners(card);
        this.handChanged();
    }

    /**
     * Have this system be told when the card's traits or modifiers change, wherever it goes among the system's cards.
     * A card that's new to this system also takes on any cost adjustment the system's cards have at the moment, so it's put right along with them when that ends.
     */
    private holdCard(card: CardState) {
        if (card.onChanged !== this.heldCardChanged && this.costAdjustment !== 0) {
            card.modifyParameter('cost', this.costAdjustment);
        }

        card.onChanged = this.heldCardChanged;
    }

    /** A card in the hand that changes is a change to the hand, which a scan that has read it shows. Cards elsewhere aren't seen that way. */
    private readonly heldCardChanged = (card: CardState) => {
        if (this.hand.includes(card)) {
            this.handChanged();
        }
    };

    /**
     * Take card(s) from the front of the deck and add them to the hand.
     */
    drawFromTop(number = 1) {
        for (let i = 0; i < number; i++) {
            if (this.hand.length >= this.maxHandSize) {
                break;
            }

            const card = this.deck.shift();

            if (card) {
                this.addCardToHand(card);
            }
        }

        this.updateDamagedCardEffect();
    }

    private updateDamagedCardEffect() {
        if (this.deck[0]?.isDamaged) {
            if (!this.hasEffect('damagedCard')) {
                this.addEffect('damagedCard');
            }
        } else {
            this.removeEffect('damagedCard', 'expired');
        }
    }

    /**
     * Take card(s) from the bottom of the deck and add them to the hand.
     */
    drawFromBottom(number = 1) {
        for (let i = 0; i < number; i++) {
            if (this.hand.length >= this.maxHandSize) {
                break;
            }

            const card = this.deck.pop();

            if (card) {
                this.addCardToHand(card);
            }
        }
    }

    /**
     * Randomly take card(s) from the hand and add them to the end of the deck.
     */
    discard(number = 1) {
        const random = this.getShip().random;

        let discarded = false;

        for (let i = 0; i < number; i++) {
            // Campaign cards (e.g. Warp Away) are never discarded at random.
            const candidates = this.hand.filter(card => !card.hasTrait('priority'));
            if (candidates.length === 0) {
                break;
            }

            const card = random.pick(candidates);
            this.hand.splice(this.hand.indexOf(card), 1);
            discarded = true;

            if (!card.hasTrait('expendable')) {
                this.deck.push(card);
            }
        }

        if (discarded) {
            this.handChanged();
        }
    }

    discardCard(cardId: number) {
        const cardIndex = this.hand.findIndex(card => card.id === cardId);
        if (cardIndex === -1) {
            return false;
        }

        const card = this.hand[cardIndex];
        if (card.hasTrait('priority')) {
            return false;
        }

        this.hand.splice(cardIndex, 1);

        if (!card.hasTrait('expendable')) {
            this.deck.push(card);
        }

        this.handChanged();
        return true;
    }

    /** Get the game state this system belongs to. */
    getWorld(): World {
        return this._world;
    }

    /** Get the ship this system belongs to. */
    getShip(): Ship {
        return this._ship;
    }

    private _linkedEngineerSystemTile?: EngineerSystemTile;

    protected get linkedEngineerSystemTile(): EngineerSystemTile {
        if (this._linkedEngineerSystemTile) {
            return this._linkedEngineerSystemTile;
        } else {
            throw new Error('This system is not linked to an engineer system tile');
        }
    }

    /** Called after a card joins or leaves the card pool, e.g. when bought or sold at a station. */
    protected cardPoolChanged() { }

    /** Called after this system's health changes, as cards are damaged or repaired. */
    protected healthChanged() { }

    /** Called as each of this system's cards is damaged, before its health is updated. */
    protected cardDamaged(_card: CardState) { }

    /** Called after cards join or leave the hand, or the cards in it change, e.g. their cost. */
    protected handChanged() { }

    /**
     * Link this system to an EngineerSystemTile so that power, health,
     * and effect changes are automatically propagated.
     */
    linkEngineerSystem(engineerSystem: EngineerSystemTile) {
        this._linkedEngineerSystemTile = engineerSystem;
    }

    private underlyingPowerLevel: number;
    @type('uint8') readonly powerLevel: number;
    maxPowerLevel: number;

    @type('uint8') readonly health: number;
    @type('uint8') readonly maxHealth: number;

    /**
     * Any attacks targeting this system will have their chance to hit modified by this percentage.
     * TODO: make use of this!
     */
    chanceToHitPercentageModifier: number = 0;

    /**
     * This system's damageable cards, wherever they physically are (hand, deck, or a slot).
     * Cards with the expendable trait are never included: they don't affect health and can't be damaged.
     */
    protected readonly cardPool = new Set<CardState>();

    /**
     * Undamaged pool cards, in the order they'll be damaged next. Cards currently occupying a
     * slot are kept after lastUnslottedIndex, so they're only damaged once every other card already is.
     */
    private readonly damageQueue: CardState[] = [];
    private lastUnslottedIndex = 0;

    /** Damaged pool cards, in the order they'll be repaired next. */
    private readonly repairQueue: CardState[] = [];

    /** Pool cards currently occupying a system-specific slot. */
    private readonly slottedCards = new Set<CardState>();

    /**
     * Populate this system's card pool from its underlying cards (skipping expendable ones),
     * and returning the number of cards in the pool, which is also the max health.
     * Cards are damaged in a random order, whatever order they're drawn in.
     */
    private initializeCardPool(cards: readonly CardState[]): number {
        for (const card of cards) {
            if (card.hasTrait('expendable')) {
                continue;
            }

            this.cardPool.add(card);
            this.damageQueue.push(card);
        }

        this.getWorld().random.shuffle(this.damageQueue);
        this.lastUnslottedIndex = this.damageQueue.length;

        return this.cardPool.size;
    }

    /**
     * Mark a pool card as occupying a slot, so it's only damaged as a last resort. No-op for
     * cards outside this system's pool (e.g. expendable cards).
     */
    protected markCardSlotted(card: CardState) {
        if (!this.cardPool.has(card) || this.slottedCards.has(card)) {
            return;
        }
        this.slottedCards.add(card);

        const index = this.damageQueue.indexOf(card);
        if (index === -1) {
            // Already damaged (in the repair queue); it'll land in the slotted section once repaired.
            return;
        }

        this.damageQueue.splice(index, 1);
        if (index < this.lastUnslottedIndex) {
            this.lastUnslottedIndex--;
        }
        this.damageQueue.push(card);
    }

    /**
     * Mark a pool card as no longer occupying a slot, randomly repositioning it among the other
     * undamaged cards. No-op for cards outside this system's pool.
     */
    protected markCardUnslotted(card: CardState) {
        if (!this.slottedCards.delete(card)) {
            return;
        }

        const index = this.damageQueue.indexOf(card);
        if (index === -1) {
            // Already damaged (in the repair queue); it'll be randomly positioned once repaired.
            return;
        }

        this.damageQueue.splice(index, 1);
        this.insertUnslotted(card);
    }

    /** Insert a card at a random position among the not-yet-slotted section of the damage queue. */
    private insertUnslotted(card: CardState) {
        const index = this.getWorld().random.getInt(this.lastUnslottedIndex + 1);
        this.damageQueue.splice(index, 0, card);
        this.lastUnslottedIndex++;
    }

    /**
     * Recompute health from the damage queue, and propagate the change to the linked engineer system.
     */
    private syncHealth() {
        (this as { health: number }).health = this.damageQueue.length;
        this.summary.update(this);
        this.linkedEngineerSystemTile.setHealthFromSystem(this);

        this.updateDamagedCardEffect();
        this.healthChanged();
    }

    /**
     * How many working pool cards are stabilised (critically damaged if they're damaged again),
     * how many are damaged (so can be repaired), and how many are critically damaged (so can't).
     */
    getDamageBreakdown() {
        const stabilised = this.damageQueue.filter(card => card.hasTrait('stabilised')).length;
        const damaged = this.repairQueue.length;
        const critical = this.cardPool.size - this.damageQueue.length - damaged;
        return { stabilised, damaged, critical };
    }

    /**
     * Adjust health by randomly damaging (negative) or repairing (positive) that many cards.
     * Slotted cards are only damaged once every other pool card is already damaged.
     */
    adjustHealth(adjustment: number) {
        const amount = Math.round(adjustment);

        if (amount < 0) {
            this.damageCards(-amount);
        } else if (amount > 0) {
            this.repairCards(amount);
        }
    }

    private damageCards(count: number) {
        for (let i = 0; i < count; i++) {
            const card = this.damageQueue[0];
            if (!card) {
                break;
            }

            this.damageCard(card);
        }

        this.syncHealth();
    }

    /** Damage every undamaged pool card that matches, wherever it is in the damage queue. */
    protected damageSpecificCards(predicate: (card: CardState) => boolean) {
        const cards = this.damageQueue.filter(predicate);
        if (cards.length === 0) {
            return;
        }

        for (const card of cards) {
            // An earlier card's own damage may already have damaged this one.
            if (this.damageQueue.includes(card)) {
                this.damageCard(card);
            }
        }

        this.syncHealth();
    }

    /** Damage an undamaged pool card, taking it out of the damage queue. Stabilised cards become critically damaged. Does nothing while the ship is beyond reach. */
    private damageCard(card: CardState) {
        if (this._ship.isBeyondReach) {
            return;
        }

        const index = this.damageQueue.indexOf(card);
        this.damageQueue.splice(index, 1);

        if (index < this.lastUnslottedIndex) {
            this.lastUnslottedIndex--;
        }

        if (card.hasTrait('stabilised')) {
            card.removeTrait('stabilised');
            card.addTrait('critical', ExtraTraitType.Normal);
        } else {
            card.addTrait('damaged', ExtraTraitType.Normal);

            // Damaged cards go into the repair queue to be potentially repaired later.
            // (Critically damaged cards do not.)
            this.getWorld().random.insert(this.repairQueue, card);
        }

        // Trigger any "damaged" effect on the card definition.
        getCardDefinition(card.type)?.damaged?.(this._world, this._ship, card);

        this.cardDamaged(card);
    }

    private repairCards(count: number) {
        for (let i = 0; i < count; i++) {
            const card = this.repairQueue.shift();
            if (!card) {
                break;
            }

            card.removeTrait('damaged');
            card.addTrait('stabilised', ExtraTraitType.Normal);

            if (this.slottedCards.has(card)) {
                this.damageQueue.push(card);
            } else {
                this.insertUnslotted(card);
            }

            // Trigger any "repaired" effect on the card definition.
            getCardDefinition(card.type)?.repaired?.(this._world, this._ship, card);
        }

        this.syncHealth();
    }

    /**
     * Fully repair up to that many damaged cards, picked as `adjustHealth` would pick them, then critically damaged ones: unlike that, they aren't left stabilised.
     * Returns how many were repaired.
     */
    fullyRepairCards(count: number): number {
        const cards = [
            ...this.repairQueue,
            ...[...this.cardPool].filter(card => card.hasTrait('critical')),
        ].slice(0, Math.max(0, count));

        for (const card of cards) {
            const repairIndex = this.repairQueue.indexOf(card);
            if (repairIndex !== -1) {
                this.repairQueue.splice(repairIndex, 1);
            }

            card.removeTrait('damaged');
            card.removeTrait('critical');

            if (this.slottedCards.has(card)) {
                this.damageQueue.push(card);
            } else {
                this.insertUnslotted(card);
            }

            getCardDefinition(card.type)?.repaired?.(this._world, this._ship, card);
        }

        if (cards.length > 0) {
            this.syncHealth();
        }

        return cards.length;
    }

    /**
     * Move the damage from a card in the hand or deck onto the last working card in the deck, which is furthest from being drawn.
     * They swap conditions, so a critically damaged card is replaced by another, and a stabilised card isn't made critical by it. Health doesn't change.
     * Returns false if that card isn't damaged, or no card in the deck can take its place.
     */
    moveDamage(cardId: number): boolean {
        const card = [...this.hand, ...this.deck].find(candidate => candidate.id === cardId);
        const replacement = [...this.deck].reverse().find(candidate => this.damageQueue.includes(candidate));
        if (!card || !card.isDamaged || !this.cardPool.has(card) || !replacement) {
            return false;
        }

        // Neither is in a slot, so each can take the other's place in line.
        this.damageQueue[this.damageQueue.indexOf(replacement)] = card;
        const repairIndex = this.repairQueue.indexOf(card);
        if (repairIndex !== -1) {
            this.repairQueue[repairIndex] = replacement;
        }

        const damage = card.hasTrait('critical') ? 'critical' : 'damaged';
        const wasStabilised = replacement.hasTrait('stabilised');

        card.removeTrait(damage);
        if (wasStabilised) {
            card.addTrait('stabilised', ExtraTraitType.Normal);
            replacement.removeTrait('stabilised');
        }
        replacement.addTrait(damage, ExtraTraitType.Normal);

        getCardDefinition(card.type)?.repaired?.(this._world, this._ship, card);
        getCardDefinition(replacement.type)?.damaged?.(this._world, this._ship, replacement);
        this.cardDamaged(replacement);

        this.syncHealth();
        return true;
    }

    cleanupAfterEncounter() {
        // First, so that whatever an effect did to this system's cards, such as their cost, is undone before they're put back.
        this.clearEffects();

        for (const card of [...this.slottedCards]) {
            this.markCardUnslotted(card);
        }

        // Damaged and critically damaged cards are all stabilised between encounters, as if they were repaired, so every encounter starts with a working deck.
        // Only a station repairs stabilised cards fully.
        for (const card of this.cardPool) {
            if (card.hasTrait('critical')) {
                card.removeTrait('critical');
                this.repairQueue.push(card);
            }
        }
        this.repairCards(this.repairQueue.length);

        // Restore the deck from the card pool. Clear down modifiers, but don't clean up extra card traits.
        this.deck.clear();
        this.deck.push(...this.cardPool);

        // And clear the hand, so that it can be repopulated.
        this.hand.clear();
        this.handChanged();

        for (const card of this.cardPool) {
            card.modifiers.clear();
        }
        this.costAdjustment = 0;

        // And again, for any that stabilising the damaged cards brought back, such as the mark of a damaged card on top of the deck.
        this.clearEffects();
    }

    /** Remove every effect on this system, each undoing whatever it did, such as raising or lowering its power. */
    private clearEffects() {
        this.linkedEngineerSystemTile.clearEffects();
    }

    /**
     * Move a deck card to the given position in the deck, e.g. when re-ordering it at a station.
     * The card pool follows the same order, so it persists when the deck is restored after an encounter.
     * Returns false if the card isn't in the deck or the position is out of range.
     */
    moveDeckCard(cardId: number, toIndex: number): boolean {
        const fromIndex = this.deck.findIndex(card => card.id === cardId);
        if (fromIndex === -1 || !Number.isInteger(toIndex) || toIndex < 0 || toIndex >= this.deck.length) {
            return false;
        }

        if (fromIndex !== toIndex) {
            this.reorderDeck(fromIndex, toIndex);
            this.reorderCardPoolFromDeck();
        }

        return true;
    }

    /**
     * Make a deck card the next one to be drawn, during an encounter. Unlike `moveDeckCard`, this doesn't last beyond it.
     * Returns false if the card isn't in the deck, or is already next.
     */
    moveToTopOfDeck(cardId: number): boolean {
        const fromIndex = this.deck.findIndex(card => card.id === cardId);
        if (fromIndex <= 0) {
            return false;
        }

        this.reorderDeck(fromIndex, 0);
        this.updateDamagedCardEffect();
        return true;
    }

    private reorderDeck(fromIndex: number, toIndex: number) {
        const order = [...this.deck];
        const [card] = order.splice(fromIndex, 1);
        order.splice(toIndex, 0, card);

        // Splicing a card back into an ArraySchema that's behind a @view isn't synced to clients correctly, so refill it instead.
        // Once we use a version with https://github.com/colyseus/schema/pull/270 in it, this can splice the card out and back in again.
        this.deck.clear();
        this.deck.push(...order);
    }

    /**
     * Permanently remove a card from the deck and the card pool, e.g. when selling it at a station. This lowers the system's max health.
     * Returns the removed card, or null if it isn't in the deck.
     */
    removeDeckCard(cardId: number): CardState | null {
        const index = this.deck.findIndex(card => card.id === cardId);
        if (index === -1) {
            return null;
        }

        const [card] = this.deck.splice(index, 1);
        this.removeFromCardPool(card);
        return card;
    }

    /** Permanently add a card to the bottom of the deck and to the card pool (unless it's expendable), raising the system's max health. */
    addDeckCard(card: CardState) {
        this.holdCard(card);
        this.deck.push(card);
        this._ship.markCardTypesSeen([card.type]);

        if (card.hasTrait('expendable') || this.cardPool.has(card)) {
            return;
        }

        this.cardPool.add(card);
        this.reorderCardPoolFromDeck();

        if (card.isDamaged) {
            this.repairQueue.push(card);
        } else {
            this.insertUnslotted(card);
        }

        (this as { maxHealth: number }).maxHealth = this.cardPool.size;
        this.syncHealth();
        this.cardPoolChanged();
    }

    private removeFromCardPool(card: CardState) {
        if (!this.cardPool.delete(card)) {
            return;
        }

        this.slottedCards.delete(card);

        const damageIndex = this.damageQueue.indexOf(card);
        if (damageIndex !== -1) {
            this.damageQueue.splice(damageIndex, 1);
            if (damageIndex < this.lastUnslottedIndex) {
                this.lastUnslottedIndex--;
            }
        }

        const repairIndex = this.repairQueue.indexOf(card);
        if (repairIndex !== -1) {
            this.repairQueue.splice(repairIndex, 1);
        }

        (this as { maxHealth: number }).maxHealth = this.cardPool.size;
        this.syncHealth();
        this.cardPoolChanged();
    }

    /** Order the card pool to match the deck, with any pool cards that aren't in the deck (e.g. in the hand) left at the end. */
    private reorderCardPoolFromDeck() {
        const ordered = [
            ...this.deck.filter(card => this.cardPool.has(card)),
            ...[...this.cardPool].filter(card => !this.deck.includes(card)),
        ];

        this.cardPool.clear();
        for (const card of ordered) {
            this.cardPool.add(card);
        }
    }

    /**
     * Fully repair this system: repair all damaged and critically damaged cards,
     * rebuilding the damage queue and the repair queue in the process.
     */
    fullyRepair() {
        // Start from a clean slate and rebuild from the card pool, so every card
        // ends up repaired regardless of which queue (or no queue) it's in.
        // Critically damaged cards live in neither queue — only in the pool —
        // so rebuilding from the pool is the only complete way to reach them.
        this.damageQueue.splice(0, this.damageQueue.length);
        this.lastUnslottedIndex = 0;
        this.repairQueue.splice(0, this.repairQueue.length);

        for (const card of this.cardPool) {
            card.removeTrait('damaged');
            card.removeTrait('critical');
            card.removeTrait('stabilised');

            this.slottedCards.delete(card);
            this.insertUnslotted(card);
        }

        this.syncHealth();

        this.clearEffects();
    }

    /**
     * Play a card from the hand by moving it to the end of the deck.
     * Ensures that all requirements are met before playing.
     * Returns the card if found and played, null otherwise.
     */
    playCard(cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string): EngineCardDefinition | null {
        const cardIndex = this.hand.findIndex(card => card.id === cardId);
        if (cardIndex === -1) {
            console.warn('card not found');
            return null;
        }

        const card = this.hand[cardIndex];

        if (card.isDamaged || card.hasTrait('unplayable')) {
            return null;
        }

        let cardDefinition = getCardDefinition(card.type);

        if (cardDefinition.targetType === 'choice') {
            if (!cardDefinition.cards.includes(cardType)) {
                console.error('card choice mismatch');
                return null;
            }

            // If playing a choice card and the specified type is one of that card's choices,
            // use that type's definition for the rest of the checks and play.
            cardDefinition = getCardDefinition(cardType);
        } else if (card.type !== cardType) {
            console.error('card type mismatch');
            return null;
        }

        const parameters = resolveParameters(cardDefinition.parameters, card.modifiers);
        const resolvedCost = parameters['cost'];

        if (this.powerLevel < resolvedCost) {
            console.warn('insufficient power to play card');
            return null;
        }

        if (targetType !== cardDefinition.targetType) {
            // Scan cards can also be played directly against an enemy using their play function.
            if (!(cardDefinition.targetType === 'scan' && targetType === 'enemy')) {
                console.error('playing card on incorrect target type');
                return null;
            }
        }

        let played: boolean;
        let slotted: boolean = false;

        // A card played on a sensor ghost is spent, finding nothing there, and the ghost vanishes. A ship card is the exception: to those it fools, the ghost is a ship to fly relative to.
        const ghost = this.findGhostTarget(cardDefinition.targetType, targetId);

        if (ghost) {
            this.exposeGhost(ghost);
            played = true;
        } else if (cardDefinition.targetType === 'no-target') {
            played = this.playNoTargetCard(cardDefinition, card, parameters);
        } else if (cardDefinition.targetType === 'weapon-slot') {
            played = this.playWeaponSlotCard(cardDefinition, card, targetId, parameters);
            slotted = true;
        } else if (cardDefinition.targetType === 'weapon') {
            played = this.playWeaponCard(cardDefinition, card, cardType, targetId, parameters);
        } else if (cardDefinition.targetType === 'enemy') {
            played = this.playEnemyCard(cardDefinition, targetId, parameters);
        } else if (cardDefinition.targetType === 'scan') {
            const targetIdParts = targetId.split('/');

            if (targetIdParts[0] === 'target') {
                let systemIndex = parseInt(targetIdParts[2]);
                if (targetIdParts.length < 3 || Number.isNaN(systemIndex)) {
                    console.error('unhandled scan card reveal target:' + targetId);
                    return null;
                }
                played = this.playScanCardReveal(cardDefinition, targetIdParts[1], systemIndex, parameters);
            } else if (targetIdParts[0] === 'vuln') {
                const system = targetIdParts[2];
                if (targetIdParts.length < 3 || !isCrewRoleName(system)) {
                    console.error('unhandled scan card vulnerability target:' + targetId);
                    return null;
                }
                played = this.playScanCardIdentify(cardDefinition, targetIdParts[1], system, parameters);
            } else if (targetIdParts[0] === 'hand') {
                const system = targetIdParts[2];
                if (targetIdParts.length < 3 || !isCrewRoleName(system)) {
                    console.error('unhandled scan card hand target:' + targetId);
                    return null;
                }
                played = this.playScanCardReadHand(targetIdParts[1], system);
            } else if (targetIdParts[0] === 'deflector') {
                if (targetIdParts.length < 2) {
                    console.error('unhandled scan card deflector target:' + targetId);
                    return null;
                }
                played = this.playCardIntoDeflectorSlot(card, cardDefinition, targetIdParts[1], parameters);
                slotted = true;
            } else {
                console.error('unhandled scan card target:' + targetId);
                return null;
            }
        } else if (cardDefinition.targetType === 'system') {
            played = this.playSystemCard(cardDefinition, targetId, parameters);
        } else if (cardDefinition.targetType === 'location') {
            played = this.playLocationCard(card, cardDefinition, targetId, parameters);
            if (played) {
                slotted = true;
            }
        } else if (cardDefinition.targetType === 'ship') {
            played = this.playShipCard(card, cardDefinition, targetId, parameters);
        } else {
            console.error(`unhandled card target type: ${cardDefinition.targetType}`);
            return null;
        }

        if (!played) {
            return null;
        }

        // Playing a route or warp card swaps the whole hand, so the index may have moved.
        this.handlePlayedCard(card, this.hand.indexOf(card), slotted);

        return cardDefinition;
    }

    private playNoTargetCard(cardDefinition: EngineNoTargetCardDefinition, card: CardState, parameters: CardParameters): boolean {
        if (!cardDefinition.play(this.getWorld(), this.getShip(), parameters, card)) {
            console.log('card refused to play');
            return false;
        }
        return true;
    }

    /**
     * The sensor ghost that a card of the given target type is being played on, if it is: one that a scan, or a card played on an enemy, was aimed at.
     * Cards that aren't played on an object (including those played on a weapon, system or place) never are.
     */
    private findGhostTarget(cardTargetType: CardTargetType, targetId: string): SensorGhost | null {
        let objectId: string;

        if (cardTargetType === 'enemy') {
            // An enemy can be aimed at a sub-target, which is taken as the ship itself.
            objectId = targetId.split(':')[0];
        } else if (cardTargetType === 'scan') {
            const [kind, id] = targetId.split('/');
            if (kind !== 'target' && kind !== 'vuln' && kind !== 'hand') {
                return null;
            }
            objectId = id;
        } else {
            return null;
        }

        const target = this.resolveTarget(objectId);
        return target instanceof SensorGhost ? target : null;
    }

    /** Called when a card is played on a sensor ghost, in place of what it would do. The ghost vanishes. */
    protected exposeGhost(ghost: SensorGhost) {
        ghost.expose();
    }

    protected playWeaponSlotCard(_cardDefinition: EngineWeaponSlotCardDefinition, _card: CardState, _targetId: string, _parameters: CardParameters): boolean {
        console.warn('non-tactical system trying to play weapon slot card');
        return false;
    }

    protected playScanCardReveal(_cardDefinition: EngineScanTargetCardDefinition, _targetId: string, _systemIndex: number, _parameters: CardParameters): boolean {
        console.warn('non-science system trying to play scan card');
        return false;
    }

    protected playScanCardIdentify(_cardDefinition: EngineScanTargetCardDefinition, _targetId: string, _system: CrewRoleName, _parameters: CardParameters): boolean {
        console.warn('non-science system trying to play scan card');
        return false;
    }

    protected playScanCardReadHand(_targetId: string, _system: CrewRoleName): boolean {
        console.warn('non-science system trying to play scan card');
        return false;
    }

    protected playCardIntoDeflectorSlot(_card: CardState, _cardDefinition: EngineScanTargetCardDefinition, _slotId: string, _parameters: CardParameters): boolean {
        console.warn('non-science system trying to play deflector slot card');
        return false;
    }

    protected playWeaponCard(_cardDefinition: EngineWeaponTargetCardDefinition, _card: CardState, _cardType: CardType, _targetId: string, _parameters: CardParameters): boolean {
        console.warn('non-tactical system trying to play weapon card');
        return false;
    }

    protected playEnemyCard(cardDefinition: EngineEnemyTargetCardDefinition, targetId: string, parameters: CardParameters): boolean {
        const target = this.resolveTarget(targetId);

        if (!target) {
            console.warn('target not found: ' + targetId);
            return false;
        }

        if (!cardDefinition.play(this.getWorld(), this.getShip(), target, null, parameters)) {
            console.log('card refused to play');
            return false;
        }

        return true;
    }

    protected playSystemCard(_cardDefinition: EngineSystemTargetCardDefinition, _targetId: string, _parameters: CardParameters): boolean {
        console.warn('non-engineer system trying to play system card');
        return false;
    }

    protected playLocationCard(_cardInstance: CardState, _cardDefinition: EngineLocationTargetCardDefinition, _targetId: string, _parameters: CardParameters): boolean {
        console.warn('non-helm system trying to play location card');
        return false;
    }

    /** Play a card on the ship with the given id, if this ship knows of it and the card's `targetRelationship` allows it. */
    protected playShipCard(card: CardState, cardDefinition: EngineShipTargetCardDefinition, targetId: string, parameters: CardParameters): boolean {
        const target = this.resolveShipTarget(targetId, cardDefinition.targetRelationship);

        if (!target) {
            console.warn('ineligible ship target: ' + targetId);
            return false;
        }

        if (!cardDefinition.play(this.getWorld(), this.getShip(), target, parameters, card)) {
            console.log('card refused to play');
            return false;
        }

        return true;
    }

    /**
     * The ship with the given id, if this ship knows of it, and it's one that a card wanting the given relationship can be played on.
     * A sensor ghost counts as a ship to a ship it fools, which is hostile to it, but to nobody else.
     */
    resolveShipTarget(targetId: string, relationship?: ShipTargetRelationship): GameObject | null {
        const target = this.resolveTarget(targetId);
        const ship = this.getShip();

        // Ship can't be imported as a value here, as it imports this, so ships are told apart by their helm.
        if (!target || (!('helmState' in target) && !(target instanceof SensorGhost && target.isTakenForShipBy(ship)))) {
            return null;
        }

        const targetRelationship = target === ship
            ? RelationshipType.Self
            : this.getWorld().factionRegistry.getRelationship(ship, target);

        return isEligibleShipTarget(targetRelationship, relationship) ? target : null;
    }

    /** Whether the card being played makes the next one cheaper (see `reduceCostOfNextCard`). */
    private reducesCostOfNextCard = false;

    /** Called by a card as it's played, to have the next card this system plays cost 1 less. It only starts once the card is out of the way, so that it isn't what uses the reduction up. */
    reduceCostOfNextCard() {
        this.reducesCostOfNextCard = true;
    }

    /** Called once a card has been played, to use up anything that was only for that card, and put it where it goes. A card that's only leaving a slot isn't being played: see `putCardAway`. */
    protected handlePlayedCard(card: CardState, cardIndex: number, playedIntoSlot: boolean): void {
        // The "reduced cost of next card" effect should be removed after a card is played.
        this.removeEffect('reducedCardCost', 'early');

        this.putCardAway(card, cardIndex, playedIntoSlot);

        if (this.reducesCostOfNextCard) {
            this.reducesCostOfNextCard = false;
            this.addEffect('reducedCardCost');
        }
    }

    /**
     * Handle where a card goes once it has been played, or leaves the slot it was played into, based on its traits.
     * - expendable: Card is destroyed (not added anywhere)
     * - unstable: Card shuffles back into the deck when played, instead of going on the end.
     * - primary: Card returns to hand, unless the hand already holds another primary card of the same type (see `CardTrait`)
     */
    protected putCardAway(card: CardState, cardIndex: number, playedIntoSlot: boolean): void {
        let removeFromHand = true;
        let addToDeck = true;
        let randomDeckPosition = false;

        if (playedIntoSlot) {
            // If playing into a slot, it leaves the hand
            addToDeck = false;
        } else if (card.hasTrait('primary') && !this.hand.some(handCard => handCard !== card && handCard.type === card.type && handCard.hasTrait('primary'))) {
            // Primary cards stay in (or come back to) the hand, unless another copy is already there.
            removeFromHand = false;
            addToDeck = false;
        } else if (card.hasTrait('expendable')) {
            // Don't add expendable cards to the deck; they are destroyed.
            addToDeck = false;
        } else if (card.hasTrait('unstable')) {
            // Unstable cards shuffle back into the deck when played.
            addToDeck = true;
            randomDeckPosition = true;
        }

        // Any extra traits are removed from a card when it is played, unless it was going into a slot.
        if (!playedIntoSlot) {
            // Get only the assigned extra traits whose type says they should be removed on play.
            const traitsToRemove = Array.from(card.extraTraits)
                .filter(([, type]) => type === ExtraTraitType.RemoveOnPlay)
                .map(([trait]) => trait);

            for (const trait of traitsToRemove) {
                card.removeTrait(trait);
            }
        }

        if (removeFromHand) {
            if (cardIndex !== -1) {
                this.hand.splice(cardIndex, 1);
                this.handChanged();
            }
        } else if (cardIndex === -1) {
            // Don't remove it from the hand ... but it's not already there. Probably it's in a slot. Add it back into the hand!
            this.returnCardToHand(card);
        }

        if (addToDeck) {
            if (randomDeckPosition) {
                this.getWorld().random.insert(this.deck, card);
            } else {
                this.deck.push(card);
            }
        }
    }

    resolveTarget(targetId: string): GameObject | null {
        if (!this.getShip().knownObjects.has(targetId)) {
            return null;
        }

        return this.getWorld().objects.get(targetId) || null;
    }

    /**
     * Adjust the power level, keeping it within bounds and propagating the change to the linked engineer system.
     */
    adjustPowerLevel(adjustment: number) {
        // Keep an "underlying" value so that effects that would adjust below 0 or above max can still be tracked and properly reversed when they effect expire.
        this.underlyingPowerLevel += adjustment;

        // The "proper" value is always clamped to within the allowed bounds.
        (this as { powerLevel: number }).powerLevel = Math.max(0, Math.min(this.underlyingPowerLevel, this.maxPowerLevel));
        this.summary.update(this);

        this.linkedEngineerSystemTile.setPowerLevelFromSystem(this);
    }

    /**
     * Get the effects currently applied to this system.
     */
    getEffects(): ArraySchema<SystemEffect> {
        return this.linkedEngineerSystemTile.effects;
    }

    /**
     * Add an effect to this system.
     */
    addEffect(effectType: NonLeveledSystemEffectType) {
        this.linkedEngineerSystemTile.addEffect(effectType);
    }

    /**
     * Remove a specific effect from this system.
     * Returns true if the effect was found and removed.
     */
    removeEffect(effect: SystemEffectType, removal: EffectRemoval): boolean {
        return this.linkedEngineerSystemTile.removeEffect(effect, removal);
    }

    adjustEffectLevel(effect: LeveledSystemEffectType, adjustment: number | undefined) {
        return this.linkedEngineerSystemTile.adjustEffectLevel(effect, adjustment);
    }

    hasEffect(effectType: SystemEffectType): boolean {
        return this.linkedEngineerSystemTile.hasEffect(effectType);
    }

    /** The level of an effect on this system, or 0 if it doesn't have it. */
    getEffectLevel(effect: LeveledSystemEffectType): number {
        return this.linkedEngineerSystemTile.getEffectLevel(effect);
    }

    get shieldPassThroughModifier(): number {
        return this.linkedEngineerSystemTile.shieldPassThroughModifier;
    }

    /**
     * Draw a card from this system's deck into its hand, if there is room.
     */
    public readonly scheduledDraw = new InterceptableAction(() => this.performScheduledDraw());

    protected performScheduledDraw() {
        this.drawFromTop();
    }

    /**
     * Fired whenever a card is added to the hand, whether drawing from the deck or any other means.
     */
    public readonly cardAddedToHand = new ListenableEvent<CardState>();

    /**
     * Adjust health on account of receiving damage.
     */
    public readonly applyDamage = new InterceptableSetter<number>((amount: number) => {
        this.adjustHealth(-Math.round(amount));
    });

    /**
     * Adjust the cost of every card associated with this system. Whatever makes an adjustment undoes it later by adjusting the other way.
     */
    adjustCostOfEveryCard(amount: number) {
        this.costAdjustment += amount;

        // A card being played into a slot is in the hand too until it has been, but is only adjusted once.
        for (const card of new Set([...this.getSlotCards(), ...this.deck, ...this.hand])) {
            card.modifyParameter('cost', amount);
        }
    }

    /** The cards this system has outside of its hand and deck, such as those in a slot. */
    protected getSlotCards(): CardState[] {
        return [];
    }
}
