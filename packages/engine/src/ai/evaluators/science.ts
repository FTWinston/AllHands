import { ScanTargetCardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { DeflectorWeakness } from 'common-data/features/cards/utils/deflectorWeakness';
import { ShipSystem, shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { getFiringSolution } from 'common-data/features/space/utils/getFiringSolution';
import { isFacingSubTarget, vulnerabilityFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { CandidatePlay, CardEvaluator, EvaluationContext } from '../types';

const SCAN_SLOT_COUNT = 4;

/** Loading a part that a found weakness names, which comes before firing (see `ScienceOfficer`), so that everything in hand that matches goes in first. */
const LOAD_SCORE = 60;
/** Finding the weakness of the system being scanned: as soon as possible while its side is within reach, or else only once there's nothing better to scan. */
const FIND_EXPOSED_SCORE = 60;
const FIND_SCORE = 40;
/** Going back to a system it knows, as that one's side is within reach, and the one it's scanning isn't. */
const RETURN_SCORE = 45;
/** Going back to any other system, as nothing to hand matches the weakness it has found. */
const GIVE_UP_SCORE = 30;

/** Whether a weak point on one of the target's systems could be hit from where this ship is now. It has to have identified the system to know. */
export function isSideExposed(ctx: EvaluationContext, targetId: string, system: ShipSystem): boolean {
    const target = ctx.world.objects.get(targetId);
    const subTarget = ctx.ship.tacticalState.subTargetsByTarget.get(targetId)?.subTargets.find(({ id }) => id === system);
    if (!target || !subTarget) {
        return false;
    }

    const { targetAspect } = getFiringSolution(ctx.ship.motion, target.motion, ctx.currentTime);
    return isFacingSubTarget(targetAspect, { id: subTarget.id, system, aspect: subTarget.aspect, arc: vulnerabilityFacingArc });
}

/** Whether the target has a weak point already, whoever made it. There's no call for another until it's gone. */
export function hasWeakPoint(ctx: EvaluationContext, targetId: string): boolean {
    return ctx.ship.tacticalState.subTargetsByTarget.get(targetId)?.subTargets.some(({ weakPoint }) => !!weakPoint) ?? false;
}

/** The parts that a scan card can give the deflector. */
function getParts(cardType: CardType) {
    const { deflectorModifier, deflectorSubstance, deflectorDelivery } = getCardDefinition(cardType) as ScanTargetCardDefinition;
    return { modifier: deflectorModifier, substance: deflectorSubstance, delivery: deflectorDelivery };
}

const partNames = ['modifier', 'substance', 'delivery'] as const;

/** The deflector slots that a scan card could be loaded into for a part of a weakness that isn't loaded yet. */
function getMatchingSlots(cardType: CardType, weakness: DeflectorWeakness, ctx: EvaluationContext) {
    const parts = getParts(cardType);
    const loaded = ctx.ship.scienceState.getLoadedParts();
    return partNames.filter(part => parts[part] === weakness[part] && loaded[part] !== weakness[part]);
}

/** Loading a card into the deflector: only to match the weakness of the system being scanned, for a ship that exploits them. */
function deflectorSlotCandidates(cardId: number, cardType: CardType, cost: number, ctx: EvaluationContext): CandidatePlay[] {
    const weakness = ctx.config.exploitsWeaknesses ? ctx.ship.scienceState.getScannedWeakness() : undefined;
    return weakness
        ? getMatchingSlots(cardType, weakness, ctx).map(slot => ({
            score: LOAD_SCORE,
            cost,
            action: { kind: 'playCard', cardId, cardType, targetType: 'scan', targetId: `deflector/${slot}` },
        }))
        : [];
}

/** Whether anything loaded, or in hand, matches a weakness that science has found. */
function canMatch(weakness: DeflectorWeakness, ctx: EvaluationContext): boolean {
    const loaded = ctx.ship.scienceState.getLoadedParts();
    return partNames.some(part => loaded[part] === weakness[part])
        || ctx.system.hand.some(({ type }) => getCardDefinition(type).targetType === 'scan' && getMatchingSlots(type, weakness, ctx).length > 0);
}

export const scanEvaluator: CardEvaluator = (card, ctx) => {
    const cost = card.getParameter('cost');
    const out: CandidatePlay[] = [];
    const science = ctx.ship.scienceState;

    const targetId = ctx.blackboard.targetId;
    if (targetId !== null && ctx.ship.knownObjects.has(targetId)) {
        const scan = (score: number, scanTarget: string) => out.push({
            score,
            cost,
            action: { kind: 'playCard', cardId: card.id, cardType: card.type, targetType: 'enemy', targetId: scanTarget },
        });

        // A ship that exploits weaknesses keeps its scan on a system while it can use what it's weak to, as the deflector only opens up the system being scanned.
        const scanned = science.scannedShipId === targetId ? science.getScannedSystemTarget() : null;
        const weakness = ctx.config.exploitsWeaknesses && scanned ? science.getScannedWeakness() : undefined;
        const isBusy = weakness !== undefined && canMatch(weakness, ctx) && !hasWeakPoint(ctx, targetId);

        const identified = science.systemOrderByTarget.get(targetId);
        for (let slot = 0; slot < SCAN_SLOT_COUNT; slot++) {
            const system = identified && shipSystems[identified.order[slot]];
            if (!system || system === 'hull') {
                if (!isBusy) {
                    scan(50 - slot, `target/${targetId}/${slot}`); // slight ordering bias keeps the choice stable
                }
            } else if (ctx.config.exploitsWeaknesses && !hasWeakPoint(ctx, targetId) && system !== scanned?.system) {
                // It's known already, so scanning it again is only to look for its weakness, or to use one found before.
                if (isSideExposed(ctx, targetId, system) && !(scanned && isSideExposed(ctx, targetId, scanned.system))) {
                    scan(RETURN_SCORE, `target/${targetId}/${slot}`);
                } else if (weakness && !isBusy) {
                    scan(GIVE_UP_SCORE, `target/${targetId}/${slot}`);
                }
            }
        }

        if (ctx.config.exploitsWeaknesses && scanned && science.canFindVulnerability && !hasWeakPoint(ctx, targetId)) {
            scan(isSideExposed(ctx, targetId, scanned.system) ? FIND_EXPOSED_SCORE : FIND_SCORE, `vuln/${targetId}/${scanned.system}`);
        }
    }

    out.push(...deflectorSlotCandidates(card.id, card.type, cost, ctx));
    return out;
};

/** Deflector-slot only: these cards' enemy plays are engine stubs (return true, no effect). */
export function deflectorOnlyEvaluator(cardType: CardType): CardEvaluator {
    return (card, ctx) => deflectorSlotCandidates(card.id, cardType, card.getParameter('cost'), ctx);
}
