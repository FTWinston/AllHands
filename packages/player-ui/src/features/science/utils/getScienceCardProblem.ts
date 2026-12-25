import { cardDefinitions, CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { resolveParameter } from 'common-ui/types/resolveParameters';

/** What science's client knows of its own situation, that decides whether some of its cards can be played. */
export type ScienceCardPlayContext = {
    /** How much Insight science holds. */
    insight: number;
    /** Whether science is scanning a ship. */
    isScanningShip: boolean;
    /** Whether science is scanning one of that ship's systems. */
    isScanningSystem: boolean;
    /** Whether that system has a vulnerability that science hasn't found yet. */
    canFindVulnerability: boolean;
};

/** What a science card needs to be scanning, to be played: a ship, or one of its systems. */
const scanRequirements: Partial<Record<CardType, 'ship' | 'system'>> = {
    eureka: 'system',
    predictiveModel: 'ship',
    plottedCourse: 'ship',
    catalyse: 'system',
    halfLife: 'system',
    crossReaction: 'system',
    saturate: 'system',
};

/**
 * Why the server wouldn't play a science card, or null if it would, as far as its client can tell: any Insight it costs has to be held, and what it needs scanned has to be being scanned.
 * The particles on a scanned system aren't known to the client, so a card that needs them may still be refused.
 */
export function getScienceCardProblem(card: { type: CardType; modifiers?: Partial<Record<string, number>> }, context: ScienceCardPlayContext): string | null {
    const insightCost = resolveParameter('insightCost', cardDefinitions[card.type].parameters, card.modifiers);
    if (context.insight < insightCost) {
        return `Needs ${insightCost} Insight`;
    }

    switch (scanRequirements[card.type]) {
        case 'ship':
            return context.isScanningShip ? null : 'Scan a ship first';
        case 'system':
            if (!context.isScanningSystem) {
                return 'Scan a system first';
            }
            return card.type === 'eureka' && !context.canFindVulnerability ? 'No vulnerability left to find' : null;
        default:
            return null;
    }
}
