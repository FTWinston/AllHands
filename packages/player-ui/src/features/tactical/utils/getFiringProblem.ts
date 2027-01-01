import { FiringState } from 'common-data/features/space/types/FiringState';

/** Why a weapon in a slot can't be fired at the target on screen just now, in a few words, or null if it can. */
export function getFiringProblem(firingState: FiringState, holdingFire: boolean, isAiming: boolean, isActive: boolean): string | null {
    if (isActive) {
        return 'Already firing';
    }

    // Weapons that are being held can't fire, whatever else is true of them.
    if (holdingFire) {
        return 'Weapons are holding fire';
    }

    // It has been fired already, and is about to shoot.
    if (isAiming) {
        return 'Already aiming';
    }

    switch (firingState) {
        case FiringState.NoWeapon:
        case FiringState.CanFire:
            return null;
        case FiringState.NotCharged:
            return 'Not charged';
        case FiringState.NoTarget:
            return 'No target';
        case FiringState.RangeTooFar:
        case FiringState.RangeTooClose:
            return 'Out of range';
        case FiringState.RelativeBearingTooWide:
            return 'Not facing the target';
        case FiringState.TargetAspectObscured:
            return 'Facing away';
        case FiringState.WeakPointForming:
            return 'Still forming';
    }
}
