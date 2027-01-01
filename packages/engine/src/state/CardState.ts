import { IMap } from '@colyseus/react';
import { MapSchema, Schema, type } from '@colyseus/schema';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';

import { resolveParameter, resolveParameters } from 'src/cards/resolveParameters';
import { getCardDefinition } from '../cards/getEngineCardDefinition';

export class CardState extends Schema implements CardInstance {
    constructor(id: number, type: CardType, modifiers = new MapSchema<number>()) {
        super();
        this.id = id;
        this.type = type;
        this.modifiers = modifiers;
    }

    @type('number') readonly id: number;
    @type('string') readonly type: CardType;
    @type({ map: 'number' }) readonly modifiers: MapSchema<number>;

    /**
     * Keys are traits granted to this specific card instance, in addition to its definition's fixed traits.
     * Values are whether the trait should be removed when the card is played.
    */
    @type({ map: 'number' }) readonly extraTraits = new MapSchema<ExtraTraitType, CardTrait>();

    /**
     * Called after this card's traits or modifiers change. The system that holds the card sets it, to announce a change to a card in its hand.
     * Not synced, and not copied by `cloneCard`.
     */
    onChanged: ((card: CardState) => void) | null = null;

    getParameters(additionalModifiers?: IMap<string, number> | null): CardParameters {
        const definition = getCardDefinition(this.type);

        return resolveParameters(definition.parameters, this.modifiers, additionalModifiers);
    }

    getParameter(parameter: string): number {
        const definition = getCardDefinition(this.type);

        return resolveParameter(parameter, definition.parameters, this.modifiers);
    }

    hasParameter(parameter: string): boolean {
        const definition = getCardDefinition(this.type);

        return parameter in definition.parameters;
    }

    hasTrait(trait: CardTrait): boolean {
        return getCardDefinition(this.type).traits?.includes(trait)
            || this.extraTraits?.has(trait);
    }

    addTrait(trait: CardTrait, type: ExtraTraitType) {
        this.extraTraits.set(trait, type);
        this.onChanged?.(this);
    }

    removeTrait(trait: CardTrait) {
        if (this.extraTraits.delete(trait)) {
            this.onChanged?.(this);
        }
    }

    get isDamaged() {
        return this.hasTrait('damaged')
            || this.hasTrait('critical');
    }

    /** Whether an encounter is keeping it in the hand (see `Encounter.keepInHand`), so it can't be discarded. */
    get isKept() {
        return this.extraTraits.has('primary') && this.hasTrait('expendable');
    }

    modifyParameter(parameter: string, adjustment: number) {
        if (!this.hasParameter(parameter)) {
            return;
        }

        const current = this.modifiers.get(parameter) || 0;
        const adjusted = current + adjustment;

        if (adjusted === 0) {
            this.modifiers.delete(parameter);
        } else {
            this.modifiers.set(parameter, adjusted);
        }

        this.onChanged?.(this);
    }

    cloneCard(newId = this.id) {
        const card = new CardState(newId, this.type);
        for (const [key, value] of this.modifiers) {
            card.modifiers.set(key, value);
        }
        for (const [trait, removeOnPlay] of this.extraTraits) {
            card.extraTraits.set(trait, removeOnPlay);
        }
        return card;
    }

    /** Make a new card with this one's traits, which is destroyed once it's played. It doesn't have this one's modifiers, as those come from what the card is part of: the copy gets its own as it joins a system's cards. */
    createExpendableCopy(newid: number) {
        const newCard = new CardState(newid, this.type);
        for (const [trait, removeOnPlay] of this.extraTraits) {
            newCard.extraTraits.set(trait, removeOnPlay);
        }
        newCard.addTrait('expendable', ExtraTraitType.Normal);
        return newCard;
    }

    static createExpendable(cardType: CardType, newId: number) {
        const state = new CardState(newId, cardType);
        state.addTrait('expendable', ExtraTraitType.Normal);
        return state;
    }
}
