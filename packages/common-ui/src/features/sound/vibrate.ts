import { isSoundEnabled } from './soundSettings';

/** Vibration patterns, in milliseconds of alternating vibration and pause. */
export const vibrations = {
    /** Your own system has been damaged. */
    ownSystemDamaged: [150, 60, 250],
    /** The ship has taken a hit somewhere. */
    shipHit: [60],
    /** Another ship has locked onto yours. */
    enemyLocked: [70, 50, 70],
    /** A ship that has Lock on yours has gained more. */
    enemyLockRaised: [35],
    /** You start dragging a card. */
    cardPickedUp: [10],
    /** You drop a card on a target. */
    cardDropped: [15],
};

/**
 * Vibrate the device, if it supports it and sound effects are enabled.
 * A new vibration replaces any that's still going. (iOS Safari doesn't support vibration at all.)
 */
export function vibrate(pattern: number[]) {
    if (isSoundEnabled() && typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(pattern);
    }
}
