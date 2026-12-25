import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import type { CardState } from '../CardState';
import type { Ship } from '../Ship';

/** What to do as a card is damaged or repaired. Each is called once the card is in its new condition, and can damage or repair other cards in turn. */
export interface CardPoolHandlers {
    cardDamaged(card: CardState): void;
    cardRepaired(card: CardState): void;
}

/**
 * The cards that make up a system's health, wherever they are (hand, deck, or a slot), and which of them will be damaged and repaired next.
 * Expendable cards are never included: they don't affect health, and can't be damaged.
 *
 * Each card is in one of three conditions, and each that's working is a point of health:
 * - working, until it's damaged. One that has been repaired is still "stabilised", which makes it critical if it's damaged again.
 * - damaged, until it's repaired, which stabilises it.
 * - critical, which an ordinary repair can't do anything for.
 *
 * Cards are damaged and repaired in a random order that's settled in advance, by each waiting in line. Those in a slot are always the last to be damaged.
 */
export class CardPool {
    constructor(
        cards: readonly CardState[],
        private readonly ship: Pick<Ship, 'random' | 'isBeyondReach'>,
        private readonly handlers: CardPoolHandlers
    ) {
        this._cards = new Set(cards.filter(card => !card.hasTrait('expendable')));

        this.unslotted.push(...this._cards);
        this.ship.random.shuffle(this.unslotted);
    }

    private _cards: Set<CardState>;

    /** Working cards that aren't in a slot, in the order they'll be damaged. */
    private readonly unslotted: CardState[] = [];

    /** Working cards that are in a slot, in the order they'll be damaged once there are no others left. */
    private readonly slotted: CardState[] = [];

    /** Damaged cards, in the order they'll be repaired. */
    private readonly damaged: CardState[] = [];

    /** Every card that's in a slot, whatever its condition, so that one repaired there goes back to waiting behind the others. */
    private readonly inSlots = new Set<CardState>();

    /** Every card in the pool, in the order that the system's deck goes back to after an encounter. */
    get cards(): ReadonlySet<CardState> {
        return this._cards;
    }

    /** Critical cards, which aren't in line for anything. */
    private get critical(): CardState[] {
        return [...this._cards].filter(card => card.hasTrait('critical'));
    }

    /** How many cards are working. */
    get health(): number {
        return this.unslotted.length + this.slotted.length;
    }

    get maxHealth(): number {
        return this._cards.size;
    }

    isWorking(card: CardState): boolean {
        return this.unslotted.includes(card) || this.slotted.includes(card);
    }

    /** How many cards are stabilised (so still working), how many are damaged, and how many are critical. */
    getBreakdown() {
        return {
            stabilised: [...this.unslotted, ...this.slotted].filter(card => card.hasTrait('stabilised')).length,
            damaged: this.damaged.length,
            critical: this.critical.length,
        };
    }

    /** Damage the next cards in line, up to that many. */
    damage(count: number) {
        for (let i = 0; i < count; i++) {
            const card = this.unslotted[0] ?? this.slotted[0];
            if (!card) {
                break;
            }

            this.damageCard(card);
        }
    }

    /** Damage every working card that matches, wherever it is in line. Returns whether there were any. */
    damageMatching(predicate: (card: CardState) => boolean): boolean {
        const cards = [...this.unslotted, ...this.slotted].filter(predicate);

        for (const card of cards) {
            // An earlier card's own damage may already have damaged this one.
            if (this.isWorking(card)) {
                this.damageCard(card);
            }
        }

        return cards.length > 0;
    }

    private damageCard(card: CardState) {
        if (this.ship.isBeyondReach) {
            return;
        }

        this.takeOutOfLine(card);

        if (card.hasTrait('stabilised')) {
            card.removeTrait('stabilised');
            card.addTrait('critical', ExtraTraitType.Normal);
        } else {
            card.addTrait('damaged', ExtraTraitType.Normal);
            this.ship.random.insert(this.damaged, card);
        }

        this.handlers.cardDamaged(card);
    }

    /** Repair the next damaged cards in line, up to that many, which leaves them stabilised. */
    repair(count: number) {
        for (let i = 0; i < count; i++) {
            const card = this.damaged.shift();
            if (!card) {
                break;
            }

            card.removeTrait('damaged');
            card.addTrait('stabilised', ExtraTraitType.Normal);
            this.putBackToWork(card);

            this.handlers.cardRepaired(card);
        }
    }

    /** Repair the next damaged cards in line, and then critical ones, up to that many, without leaving them stabilised. Returns how many there were. */
    repairFully(count: number): number {
        let repaired = 0;

        while (repaired < count) {
            const card = this.damaged.shift() ?? this.critical[0];
            if (!card) {
                break;
            }

            card.removeTrait('damaged');
            card.removeTrait('critical');
            this.putBackToWork(card);
            repaired++;

            this.handlers.cardRepaired(card);
        }

        return repaired;
    }

    /** Repair every damaged card, and then every critical one, which leaves them all stabilised. */
    stabiliseAll() {
        for (const card of this.critical) {
            card.removeTrait('critical');
            this.damaged.push(card);
        }

        this.repair(Infinity);
    }

    /**
     * Make every card as good as new, and put them in a new order.
     * This doesn't call `cardRepaired`, so whatever the damage did to the ship is for the caller to undo.
     */
    renew() {
        this.unslotted.length = 0;
        this.slotted.length = 0;
        this.damaged.length = 0;

        for (const card of this._cards) {
            card.removeTrait('damaged');
            card.removeTrait('critical');
            card.removeTrait('stabilised');
            this.putBackToWork(card);
        }
    }

    /**
     * Move the damage from one card onto a working one, neither being in a slot. They swap conditions and places in line,
     * so a critical card is replaced by another, and a stabilised one isn't made critical by it.
     * Returns false if there's no damage to move, or the other card can't take it.
     */
    moveDamage(from: CardState, to: CardState): boolean {
        const toIndex = this.unslotted.indexOf(to);
        if (!this._cards.has(from) || !from.isDamaged || this.inSlots.has(from) || toIndex === -1) {
            return false;
        }

        this.unslotted[toIndex] = from;
        const fromIndex = this.damaged.indexOf(from);
        if (fromIndex !== -1) {
            this.damaged[fromIndex] = to;
        }

        const damage = from.hasTrait('critical') ? 'critical' : 'damaged';
        from.removeTrait(damage);
        if (to.hasTrait('stabilised')) {
            from.addTrait('stabilised', ExtraTraitType.Normal);
            to.removeTrait('stabilised');
        }
        to.addTrait(damage, ExtraTraitType.Normal);

        this.handlers.cardRepaired(from);
        this.handlers.cardDamaged(to);
        return true;
    }

    /** A card has gone into a slot. Does nothing for one that isn't in the pool, such as an expendable card. */
    markSlotted(card: CardState) {
        if (this._cards.has(card) && !this.inSlots.has(card)) {
            this.inSlots.add(card);
            this.moveInLine(card);
        }
    }

    /** A card has come out of a slot, so goes back among the others. */
    markUnslotted(card: CardState) {
        if (this.inSlots.delete(card)) {
            this.moveInLine(card);
        }
    }

    /** Every slot has been emptied. */
    markAllUnslotted() {
        for (const card of [...this.inSlots]) {
            this.markUnslotted(card);
        }
    }

    /** Add a card, in whatever condition it's in. Returns false if it's already in the pool, or is expendable, so never can be. */
    add(card: CardState): boolean {
        if (card.hasTrait('expendable') || this._cards.has(card)) {
            return false;
        }

        this._cards.add(card);

        if (card.hasTrait('damaged')) {
            this.damaged.push(card);
        } else if (!card.hasTrait('critical')) {
            this.putBackToWork(card);
        }

        return true;
    }

    /** Remove a card, whatever condition it's in. Returns false if it isn't in the pool. */
    remove(card: CardState): boolean {
        this.takeOutOfLine(card);
        this.inSlots.delete(card);
        return this._cards.delete(card);
    }

    /** Put the pool in the same order as the deck, with any cards that aren't in the deck left at the end. This doesn't change the order they'll be damaged in. */
    matchOrder(deck: Iterable<CardState>) {
        this._cards = new Set([
            ...[...deck].filter(card => this._cards.has(card)),
            ...this._cards,
        ]);
    }

    /** Put a card that's now working in line to be damaged: behind all of the others if it's in a slot, or anywhere among those that aren't. */
    private putBackToWork(card: CardState) {
        if (this.inSlots.has(card)) {
            this.slotted.push(card);
        } else {
            this.ship.random.insert(this.unslotted, card);
        }
    }

    /** Find a new place in line for a card that has gone into a slot, or come out of one. If it isn't working, that waits until it's repaired. */
    private moveInLine(card: CardState) {
        if (this.isWorking(card)) {
            this.takeOutOfLine(card);
            this.putBackToWork(card);
        }
    }

    private takeOutOfLine(card: CardState) {
        for (const line of [this.unslotted, this.slotted, this.damaged]) {
            const index = line.indexOf(card);
            if (index !== -1) {
                line.splice(index, 1);
            }
        }
    }
}
