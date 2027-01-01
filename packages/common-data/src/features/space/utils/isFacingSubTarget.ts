import { SubTargetInfo } from '../types/GameObjectInfo';
import { clampAngle } from './vectors';

/** How far round from straight out of its side a system can be hit from, in radians, either way. Beyond this, it's on the far side of the ship. */
export const subTargetFacingArc = 2 * Math.PI / 3;

/** How far round from straight out of its side a vulnerability can be hit from, in radians, either way: only from off that side, so the helm has to get the ship there. */
export const vulnerabilityFacingArc = Math.PI / 3;

/**
 * Whether a sub-target can be hit from the given aspect (see `FiringSolution.targetAspect`): only from within its arc of straight out from the side it's on.
 * For a system, that's anywhere but the far side of its ship. One with no aspect can be hit from anywhere.
 */
export function isFacingSubTarget(
    aspect: number,
    subTarget: SubTargetInfo
): boolean {
    const subTargetAspect = subTarget.aspect ?? null;
    return subTargetAspect === null || Math.abs(clampAngle(subTargetAspect - aspect)) <= (subTarget.arc ?? subTargetFacingArc);
}
