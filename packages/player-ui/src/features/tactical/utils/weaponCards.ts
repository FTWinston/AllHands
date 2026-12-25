import { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { CardType, cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { WeaponModifierRules, weaponTakesModifier } from 'common-data/features/cards/utils/weaponTakesModifier';
import { resolveParameters } from 'common-ui/types/resolveParameters';
import { canSpendCard, CardWithTraits, hasCardTrait } from 'src/features/cardui/utils/cardTraits';

type Modifiers = Partial<Record<string, number>> | null;

/** The parts of a weapon slot that say whether a card can be played on it. */
type SlotState = {
    card: CardWithTraits & { modifiers?: Modifiers } | null;
    modifiers?: Modifiers;
    modified: boolean;
    charge: number;
    hasBeenFullyCharged: boolean;
};

/** The parts of a weapon slot that say whether it can be charged. */
type ChargeableSlotState = {
    card: CardWithTraits | null;
    charge: number;
    hasBeenFullyCharged: boolean;
};

/**
 * Whether a weapon-target card can be played on a weapon slot, as its modifier: it needs a weapon loaded, of a kind the card goes on,
 * that doesn't yet have a modifier and isn't energised. Mirrors the server's `WeaponSlotState.canTakeModifier`.
 */
export function canPlayOnWeapon(rules: WeaponModifierRules, slot: SlotState): boolean {
    const { card } = slot;

    // A modifier is chosen before the weapon's charged. Mirrors the server's `WeaponSlotState.canBeModified`.
    if (!card || slot.modified || slot.charge > 0 || slot.hasBeenFullyCharged || hasCardTrait(card, 'energised')) {
        return false;
    }

    return weaponTakesModifier(rules, {
        hasTrait: trait => hasCardTrait(card, trait),
        parameters: resolveParameters(cardDefinitions[card.type].parameters, card.modifiers, slot.modifiers),
    });
}

/**
 * How long a weapon's target has been held in its firing arc and range, in ms, if the weapon has to hold its aim before it can fire (a cumbersome one).
 * Undefined for any other weapon, and for any while the helm is holding the ship steady. Mirrors the server's `TacticalState.getAimedFor`.
 */
export function getAimedFor(
    slot: { card: CardWithTraits | null; aimStartTimes?: Partial<Record<string, number>> | null },
    targetId: string | null,
    currentTime: number,
    aimSteadied: boolean
): number | undefined {
    if (!slot.card || aimSteadied || !hasCardTrait(slot.card, 'cumbersome')) {
        return undefined;
    }

    const startTime = targetId === null ? undefined : slot.aimStartTimes?.[targetId];
    return startTime === undefined ? 0 : Math.max(0, currentTime - startTime);
}

/** Whether a weapon in a slot that stays active once fired (one with a `drainPerSecond` parameter) has been fired, and is still active on its target. */
export function isWeaponActive(slot: { activeTargetId?: string }): boolean {
    return !!slot.activeTargetId;
}

/**
 * Whether a weapon has been loaded, so can fire as long as it has charge for a shot: once it has been fully charged, or before that if it has a hair trigger.
 * Mirrors the server's `WeaponSlotState.isLoaded`.
 */
export function isWeaponLoaded(slot: Pick<ChargeableSlotState, 'card' | 'hasBeenFullyCharged'>): boolean {
    return slot.hasBeenFullyCharged || (!!slot.card && hasCardTrait(slot.card, 'hairTrigger'));
}

/**
 * Whether cards can be spent on a weapon slot's charge meter, given its weapon's total charge. It needs a weapon loaded, with room for more charge,
 * that hasn't been fully charged yet, or is rechargeable (any number of times, even while active). Mirrors the server's `WeaponSlotState.canBeCharged`.
 */
export function canChargeWeapon(slot: ChargeableSlotState, totalCharge: number): boolean {
    if (!slot.card || slot.charge >= totalCharge) {
        return false;
    }

    return !slot.hasBeenFullyCharged || hasCardTrait(slot.card, 'rechargeable');
}

/**
 * Whether a card from the hand can be spent on a weapon's charge meter: only weapon and weapon slot cards can, and only those that can be spent at all.
 * Mirrors the server's `TacticalState.chargeWeaponSlot`.
 */
export function canSpendOnCharge(card: CardWithTraits): boolean {
    const { targetType } = cardDefinitions[card.type];
    return (targetType === 'weapon' || targetType === 'weapon-slot') && getChargeValue({ type: card.type }) > 0 && canSpendCard(card);
}

/**
 * How much charge a card adds to a weapon when it's spent on the weapon's charge meter: its `chargeValue` parameter if it has one, otherwise its cost.
 * Mirrors the server's `TacticalState.chargeWeaponSlot`.
 */
export function getChargeValue(card: { type: CardType; modifiers?: Partial<Record<string, number>> | null }): number {
    const { parameters } = cardDefinitions[card.type] as CardDefinition;
    const resolve = (name: string) => (parameters[name] ?? 0) + (card.modifiers?.[name] ?? 0);
    return resolve('chargeValue') || resolve('cost');
}
