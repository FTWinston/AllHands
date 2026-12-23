import { cardDefinitions, CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { resolveParameter } from 'common-ui/types/resolveParameters';

/** What the helm knows that decides whether a card can be played now, besides its cost. */
export type HelmCardPlayContext = {
    /** How many levels of Momentum the ship has. */
    momentumLevel: number;
    /** Whether the maneuver being flown is a Gun Platform one: one that holds the ship steady, or fires up a steady platform to shoot from. */
    flyingSteadyPlatform: boolean;
    /** Whether a maneuver is being flown at all. */
    maneuvering?: boolean;
};

/**
 * Why a helm card can't be played now, or null if it can, besides whether there's the power for it: a card that needs or spends Momentum can't be played without enough of it,
 * Snap Roll can't be played unless a maneuver is being flown, and Hold Fast can't be played unless a Gun Platform maneuver is being flown.
 * The engine refuses such cards too; this is so the helm can see that, by the card being outlined in red, and what it needs.
 */
export function getHelmCardProblem(card: { type: CardType; modifiers?: Partial<Record<string, number>> }, context: HelmCardPlayContext): string | null {
    const parameters = cardDefinitions[card.type].parameters;
    const needed = Math.max(
        resolveParameter('minMomentum', parameters, card.modifiers),
        resolveParameter('momentumCost', parameters, card.modifiers)
    );

    // Snap Roll cuts a maneuver short, so needs one to cut.
    if (card.type === 'snapRoll' && !context.maneuvering) {
        return 'Only during a maneuver';
    }

    if (card.type === 'holdFast' && !context.flyingSteadyPlatform) {
        return 'Only during a maneuver it lists';
    }

    return context.momentumLevel < needed ? `Needs ${needed} Momentum` : null;
}
