import { SubTargetInfo } from '../types/GameObjectInfo';
import { clampAngle } from './vectors';

/** How far round from straight out of its side a sub-target can be hit from, in radians, either way. Beyond this, it's on the far side of the ship. */
export const subTargetFacingArc = 2 * Math.PI / 3;

/** Whether a sub-target can be hit from the given aspect (see `FiringSolution.targetAspect`): it can't from the side of its ship opposite it. One with no aspect can be hit from anywhere. */
export function isFacingSubTarget(
    aspect: number,
    subTarget: SubTargetInfo
): boolean {
    return subTarget.aspect === null || Math.abs(clampAngle(subTarget.aspect - aspect)) <= subTargetFacingArc;
}
