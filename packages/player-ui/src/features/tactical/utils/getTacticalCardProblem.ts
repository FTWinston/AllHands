import { cardDefinitions, CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { WeaponSlotInfo } from 'common-data/features/space/types/GameObjectInfo';
import { getShotsLeft } from 'common-data/features/space/utils/weaponShots';
import { resolveParameter, resolveParameters } from 'common-ui/types/resolveParameters';
import { maxLockLevel } from './lockPips';
import { isWeaponLoaded } from './weaponCards';
import type { Snapshot } from '@colyseus/react';

/** What tactical knows that decides whether a card can be played now, besides its cost. */
export type TacticalCardPlayContext = {
    /** Whether there's a target on tactical's screen, for cards that act on "your target". */
    hasTarget: boolean;
    /** How many levels of Lock are held against that target. */
    targetLockLevel: number;
    /** How many levels of Lock are held, whichever ship that's against. */
    lockLevel: number;
    /** Whether weapons can't fire just now (see the Hold Fire card). */
    holdingFire: boolean;
    /** Whether any weapon has a shot ready (see `hasShotReady`). */
    shotReady: boolean;
};

/**
 * Why a tactical card can't be played now, or null if it can, besides whether there's the power for it: some act on tactical's target, so need one, and some need Lock.
 * The engine refuses such cards too; this is so tactical can see that, by the card being outlined in red, and what it needs.
 * A card that goes on a weapon never has a problem, as it can be spent as charge: one that can go on a weapon now is highlighted instead.
 */
export function getTacticalCardProblem(card: { type: CardType; modifiers?: Partial<Record<string, number>> }, context: TacticalCardPlayContext): string | null {
    switch (card.type) {
        case 'acquireLock':
            if (!context.hasTarget) {
                return 'No target';
            }
            return context.targetLockLevel >= maxLockLevel ? 'Lock is already full' : null;
        case 'paintTarget':
            return context.hasTarget ? null : 'No target';
        case 'holdFire':
            if (context.holdingFire) {
                return 'Already holding fire';
            }
            return context.hasTarget ? null : 'No target';
        case 'calledShot': {
            const needed = resolveParameter('lockCost', cardDefinitions.calledShot.parameters, card.modifiers);
            return context.lockLevel < needed ? `Needs ${needed} Lock` : null;
        }
        case 'alphaStrike':
            if (context.lockLevel <= 0) {
                return 'Needs 1 Lock';
            }
            if (context.holdingFire) {
                return 'Weapons are holding fire';
            }
            return context.shotReady ? null : 'No weapon is ready';
        default:
            return null;
    }
}

/**
 * Whether any weapon is loaded, with a shot left. One that holds its target, rather than shooting it, doesn't count.
 * This doesn't say whether it's in arc and range, as that changes from moment to moment, and a card that has a problem can't be played at all: the server has the last word on that.
 */
export function hasShotReady(slots: Snapshot<WeaponSlotInfo[]>): boolean {
    return slots.some((slot) => {
        if (!slot.card || !isWeaponLoaded(slot)) {
            return false;
        }

        const parameters = resolveParameters(cardDefinitions[slot.card.type].parameters, slot.card.modifiers, slot.modifiers);
        return !parameters['drainPerSecond'] && getShotsLeft(slot.charge, parameters) > 0;
    });
}
