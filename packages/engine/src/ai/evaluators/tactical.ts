import { WeaponTargetCardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { CardType, cardDefinitions, WeaponSlotTargetedCardType, WeaponTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getFiringSolution } from 'common-data/features/space/utils/getFiringSolution';
import { WeaponSlotState } from 'src/state/systems/tactical/WeaponSlotState';
import { CandidatePlay, CardEvaluator, EvaluationContext } from '../types';

export function targetRange(ctx: EvaluationContext): number | null {
    const targetId = ctx.blackboard.targetId;
    if (targetId === null || !ctx.ship.knownObjects.has(targetId)) {
        return null;
    }
    const target = ctx.world.objects.get(targetId);
    if (!target) {
        return null;
    }
    return getFiringSolution(ctx.ship.motion, target.motion, ctx.currentTime).range;
}

/** Charge decays in ~30s: charging far outside range wastes the play. */
export function chargeScore(slot: WeaponSlotState, ctx: EvaluationContext): number {
    const range = targetRange(ctx);
    if (range === null) {
        return 8;
    }
    const maxRange = slot.getParameter('maxRange');
    if (range <= maxRange) {
        return 55;
    }
    if (range <= maxRange * 2) {
        return 30;
    }
    return 8;
}

/** How much more a weapon that would reach the target is worth loading than one that wouldn't. */
const REACHES_TARGET_BONUS = 5;

/** `scoreOffset` rates a weapon above or below the usual, e.g. one that does no damage. */
export function weaponLoadEvaluator(cardType: WeaponSlotTargetedCardType, scoreOffset = 0): CardEvaluator {
    return (card, ctx) => {
        const cost = card.getParameter('cost');
        const range = targetRange(ctx);
        const reaches = range !== null && range <= card.getParameter('maxRange') && range >= card.getParameter('minRange');
        const out: CandidatePlay[] = [];
        for (const slot of ctx.ship.tacticalState.slots) {
            if (slot.card) {
                continue;
            }
            out.push({
                score: (ctx.blackboard.targetId !== null ? 45 : 30) + scoreOffset + (reaches ? REACHES_TARGET_BONUS : 0),
                cost,
                action: { kind: 'playCard', cardId: card.id, cardType, targetType: 'weapon-slot', targetId: slot.id },
            });
        }
        return out;
    };
}

/** Above charging a weapon in range (see `chargeScore`), as a weapon only takes a modifier before it's charged. */
const MODIFIER_SCORE = 60;

export function weaponModifierEvaluator(cardType: WeaponTargetedCardType, primeBias = 0): CardEvaluator {
    return modifierEvaluator(cardType, () => MODIFIER_SCORE + primeBias);
}

/** For a modifier that readies its weapon by itself: like charging, that's wasted far from the target, as the charge would decay before the weapon could be fired. */
export function chargingModifierEvaluator(cardType: WeaponTargetedCardType): CardEvaluator {
    return modifierEvaluator(cardType, (slot, ctx) => chargeScore(slot, ctx) + 5);
}

function modifierEvaluator(cardType: WeaponTargetedCardType, getScore: (slot: WeaponSlotState, ctx: EvaluationContext) => number): CardEvaluator {
    // Some modifiers only go on one kind of weapon (e.g. High Yield on a torpedo).
    const { requiredWeaponTrait } = cardDefinitions[cardType] as WeaponTargetCardDefinition;

    return (card, ctx) => {
        const cost = card.getParameter('cost');
        const out: CandidatePlay[] = [];
        for (const slot of ctx.ship.tacticalState.slots) {
            if (!slot.card || !slot.canBeModified()) {
                continue;
            }
            if (requiredWeaponTrait && !slot.card.hasTrait(requiredWeaponTrait)) {
                continue;
            }
            const action = { kind: 'playCard' as const, cardId: card.id, cardType: cardType as CardType, targetType: 'weapon' as const, targetId: slot.id };
            out.push({ score: getScore(slot, ctx), cost, action });
        }
        return out;
    };
}
