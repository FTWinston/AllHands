import { countMatchingParts } from 'common-data/features/cards/utils/deflectorWeakness';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { hasWeakPoint, isSideExposed } from '../evaluators/science';
import { CandidatePlay, EvaluationContext } from '../types';
import { Officer } from './Officer';
import type { EngineEnemyTargetCardDefinition } from 'src/cards/EngineCardDefinition';

/** Just below loading a part that matches (60), so that everything to hand goes in first. */
const FIRE_DEFLECTOR_SCORE = 55;

/** With only one part of a weakness loaded, how long science holds out for another before it fires anyway (game time, in ms). */
export const HOLD_OUT_MS = 12_000;

/**
 * Science of a ship with any deflector parts in its deck keeps its scan on one system of its target, finds what that's weak to, loads whatever matches, and fires.
 * Any other only scans, to tell tactical what it can aim at. (The scanning, finding and loading are in `scanEvaluator`.)
 */
export class ScienceOfficer extends Officer {
    readonly role = 'science' as const;

    /** When the deflector first matched any of the weakness it's to be fired at, or null while it doesn't. */
    private matchedSince: number | null = null;

    protected override standingCandidates(ctx: EvaluationContext): CandidatePlay[] {
        return this.ship.scienceState.hasDeflectorParts ? this.deflectorCandidates(ctx) : [];
    }

    /** Fire the deflector once it would open a weak point that tactical could hit from here. */
    private deflectorCandidates(ctx: EvaluationContext): CandidatePlay[] {
        const science = this.ship.scienceState;
        const { targetId } = ctx.blackboard;
        const scanned = science.getScannedSystemTarget();
        const weakness = science.getScannedWeakness();
        if (targetId === null || scanned?.ship.id !== targetId || !weakness || !this.ship.knownObjects.has(targetId)
            || !ctx.world.factionRegistry.areHostile(this.ship, scanned.ship)) {
            this.matchedSince = null;
            return [];
        }

        const { modifier, substance, delivery } = science.getLoadedParts();
        const matches = countMatchingParts(weakness, { modifier: modifier ?? 'Modulated', substance: substance ?? 'Graviton', delivery: delivery ?? 'Field' });
        this.matchedSince = matches > 0 ? this.matchedSince ?? ctx.currentTime : null;
        if (this.matchedSince === null || hasWeakPoint(ctx, targetId) || !isSideExposed(ctx, targetId, scanned.system)
            || (matches === 1 && ctx.currentTime - this.matchedSince < HOLD_OUT_MS)) {
            return [];
        }

        // Only checked once what it's loaded with has been, so that the time spent cooling down counts towards holding out.
        if (science.deflectorCooldown) {
            return [];
        }

        const { deflectorCard } = science;
        const definition = getCardDefinition(deflectorCard.type) as EngineEnemyTargetCardDefinition;
        if (definition.reaches && !definition.reaches(ctx.world, this.ship, scanned.ship)) {
            return [];
        }

        return [{
            score: FIRE_DEFLECTOR_SCORE,
            cost: deflectorCard.getParameter('cost'),
            action: { kind: 'playCard', cardId: deflectorCard.id, cardType: deflectorCard.type, targetType: 'enemy', targetId },
        }];
    }
}
