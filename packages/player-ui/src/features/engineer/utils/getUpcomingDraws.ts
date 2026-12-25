import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { getSystemsFedByReactorCard } from 'common-data/features/cards/utils/getSystemsFedByReactorCard';
import { isReactorFeedTrait, parseReactorFeedTrait } from 'common-data/features/cards/utils/reactorFeedTraits';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { isCardDamaged } from 'src/features/cardui/utils/cardTraits';
import type { Snapshot } from '@colyseus/react';

/** What one of the reactor's cards will do when it's drawn. */
export type UpcomingDraw = {
    cardId: number;
    /** The systems it makes draw a card. */
    systems: ShipSystem[];
    /** It's damaged, so the systems it's for won't draw after all. */
    isDamaged: boolean;
    /** It's for a different system than it would usually be. */
    isRerouted: boolean;
};

/** As many as the Reroute and Split Feed cards change, so the engineer can see what they'd be changing. */
export const upcomingDrawCount = 4;

/** What the next few of the reactor's cards will do, soonest first, given its deck in draw order. */
export function getUpcomingDraws(reactorDeck: Snapshot<CardInstance[]>): UpcomingDraw[] {
    return reactorDeck.slice(0, upcomingDrawCount).map((card) => {
        const extraTraits = Object.keys(card.extraTraits ?? {});

        return {
            cardId: card.id,
            systems: getSystemsFedByReactorCard(card.type, extraTraits),
            isDamaged: isCardDamaged(card),
            isRerouted: extraTraits.some(trait => isReactorFeedTrait(trait) && parseReactorFeedTrait(trait).kind === 'rerouted'),
        };
    });
}
