import { cardDefinitions, CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { WeaponSlotInfo } from 'common-data/features/space/types/GameObjectInfo';
import { getShotsLeft } from 'common-data/features/space/utils/weaponShots';
import { resolveParameter, resolveParameters } from 'common-ui/types/resolveParameters';
import { maxLockLevel } from './lockPips';
import type { Snapshot } from '@colyseus/react';

/** What tactical knows that decides whether a card can be played now, besides its cost. */
export type TacticalCardPlayContext = {
    /** Whether there's a target on tactical's screen, for cards that are played on one. */
    hasTarget: boolean;
    /** How many levels of Lock are held against that target. */
    targetLockLevel: number;
    /** How many levels of Lock are held, whichever ship that's against. */
    lockLevel: number;
    /** Whether weapons can't fire just now (see the Hold Fire card). */
    holdingFire: boolean;
    /** Whether a shot has been called already, and not yet been fired (see the Called Shot card). */
    shotCalled: boolean;
    /** Whether any weapon has charge for a shot (see `hasShotCharged`). */
    shotCharged: boolean;
};

/**
 * Why a tactical card can't be played now, or null if it can, besides whether there's the power for it: some are played on a ship, so need one on screen, and some need Lock on that ship.
 * The engine refuses such cards too; this is so tactical can see that, by the card being outlined in red, and what it needs.
 * A card that goes on a weapon never has a problem: one that can go on a weapon now is highlighted instead. Any card, problem or not, can still be spent as charge.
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
            if (context.shotCalled) {
                return 'Shot already called';
            }
            const needed = resolveParameter('lockCost', cardDefinitions.calledShot.parameters, card.modifiers);
            if (context.lockLevel < needed) {
                return `Needs ${needed} Lock`;
            }
            return context.targetLockLevel > 0 ? null : 'Lock is on another ship';
        }
        case 'alphaStrike':
            if (context.lockLevel <= 0) {
                return 'Needs 1 Lock';
            }
            if (context.targetLockLevel <= 0) {
                return 'Lock is on another ship';
            }
            if (context.holdingFire) {
                return 'Weapons are holding fire';
            }
            return context.shotCharged ? null : 'No shots charged';
        default:
            return null;
    }
}

/** Whether a card can only be played on the ship that Lock is held against. Mirrors the server, where their `play` refuses any other. */
export function needsLockedShip(type: CardType): boolean {
    return type === 'calledShot' || type === 'alphaStrike';
}

/**
 * Whether any weapon has charge for a shot, whether or not it has been fully charged, as an Alpha Strike fires either. One that holds its target, rather than shooting it, doesn't count.
 * This doesn't say whether it's in arc and range, as that changes from moment to moment, and a card that has a problem can't be played at all: the server has the last word on that.
 */
export function hasShotCharged(slots: Snapshot<WeaponSlotInfo[]>): boolean {
    return slots.some((slot) => {
        if (!slot.card) {
            return false;
        }

        const parameters = resolveParameters(cardDefinitions[slot.card.type].parameters, slot.card.modifiers, slot.modifiers);
        return !parameters['drainPerSecond'] && getShotsLeft(slot.charge, parameters) > 0;
    });
}
