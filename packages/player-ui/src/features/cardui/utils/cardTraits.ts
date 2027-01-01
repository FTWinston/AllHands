import { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { CardType, cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';

/** A card, wherever it is: its type, and any traits it has gained. */
export type CardWithTraits = {
    type: CardType;
    extraTraits?: Partial<Record<CardTrait, unknown>> | null;
};

/** Whether a card has a trait, either from its definition or gained since. Mirrors the server's `CardState.hasTrait`. */
export function hasCardTrait(card: CardWithTraits, trait: CardTrait): boolean {
    return (cardDefinitions[card.type] as CardDefinition).traits?.includes(trait)
        || card.extraTraits?.[trait] !== undefined;
}

/** Whether a card is damaged, critically or otherwise, so can't be used. Mirrors the server's `CardState.isDamaged`. */
export function isCardDamaged(card: CardWithTraits): boolean {
    return hasCardTrait(card, 'damaged') || hasCardTrait(card, 'critical');
}

/** Whether a card can be discarded, as far as it goes: not if an encounter is keeping it in the hand. Mirrors the server's `CardState.isKept`. Priority cards can't be either, which `canPlayOn` sees to. */
export function canDiscardCard(card: CardWithTraits): boolean {
    return card.extraTraits?.primary === undefined || !hasCardTrait(card, 'expendable');
}

/**
 * Whether a card can be spent on a meter (charge, repair) rather than played: not if it's damaged or priority.
 * Mirrors the server's `CrewSystemState.findCardForCapacity`, apart from the card's cost.
 */
export function canSpendCard(card: CardWithTraits): boolean {
    return !isCardDamaged(card) && !hasCardTrait(card, 'priority');
}
