import { clampAngle } from 'src/features/space/utils/vectors';
import { CrewRoleName } from './CrewRole';
import { ShipSystem } from './ShipSystem';

/** Which side of a ship a system is on. A system can be hit from most angles, but not from the side opposite it (see `isFacingSubTarget`). */
export type SystemSide = 'bow' | 'port' | 'starboard' | 'stern';

export const systemSides: readonly SystemSide[] = ['bow', 'port', 'starboard', 'stern'];

/** Where each crew system is on a ship whose design doesn't say otherwise: weapons at the front, engines at the back, sensors to port and engineering to starboard. */
export const defaultSystemSides: Readonly<Record<CrewRoleName, SystemSide>> = {
    tactical: 'bow',
    helm: 'stern',
    science: 'port',
    engineer: 'starboard',
};

/** The side the given system is on, on a ship whose design doesn't say otherwise. The hull and reactor are on no side: they can be hit from anywhere. */
export function getDefaultSystemSide(system: ShipSystem): SystemSide | null {
    return system === 'hull' || system === 'reactor' ? null : defaultSystemSides[system];
}

/** How far round from a ship's bow each side is, as a ship's angle (which goes the opposite way round to Math.atan2's): port is to its left, starboard to its right. */
const sideOffsets: Readonly<Record<SystemSide, number>> = {
    bow: 0,
    port: Math.PI / 2,
    starboard: -Math.PI / 2,
    stern: Math.PI,
};

/** The angle of the direction straight out from the given side of a ship facing the given angle, as a ship's angle: it points along (cos, -sin) of it. */
export function getSideDirection(shipAngle: number, side: SystemSide): number {
    return clampAngle(shipAngle + sideOffsets[side]);
}

/**
 * The aspect (see `FiringSolution.targetAspect`) that a ship is seen from by another straight out from the given side of it.
 * An aspect of 0 is from straight behind it, with its stern facing the shooter.
 */
export function getSideAspect(side: SystemSide): number {
    return clampAngle(sideOffsets[side] - Math.PI);
}

/** Which side of a ship faces another that sees it from the given aspect (see `FiringSolution.targetAspect`): whichever's direction is closest. */
export function getAspectSide(aspect: number): SystemSide {
    let closest: SystemSide = 'bow';
    let closestGap = Infinity;

    for (const side of systemSides) {
        const gap = Math.abs(clampAngle(aspect - getSideAspect(side)));
        if (gap < closestGap) {
            closest = side;
            closestGap = gap;
        }
    }

    return closest;
}
