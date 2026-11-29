import { Position } from '../../space/types/Position';
import { Vector2D } from '../../space/types/Vector2D';
import { clampAngle } from '../../space/utils/vectors';

/** A point along a Juke: where the ship is, and which way it faces, this many milliseconds after the maneuver starts. */
export type MomentumManeuverKeyframe = Position & { time: number };

/** Which way, as the ship faces, it turns or steps: left is to port (anticlockwise), right is to starboard (clockwise). */
export type ManeuverSide = 'left' | 'right';

/** How long a Juke takes, in milliseconds. */
export const jukeDuration = 600;

/** How far a Juke yaws towards the side it steps to, partway through, in radians. */
const jukeYaw = 0.3;

/**
 * The side of a ship, as it faces, that's away from a point: right if the point is to its left, and left if it's to its right.
 * Starboard if there's no point, or it's dead ahead or behind.
 */
export function getSideAwayFrom(start: Position, point: Vector2D | null | undefined): ManeuverSide {
    if (!point) {
        return 'right';
    }

    // A ship points along (cos, -sin) of its angle, so its left is along (-sin, -cos).
    const leftness = (point.x - start.x) * -Math.sin(start.angle) + (point.y - start.y) * -Math.cos(start.angle);
    return leftness < 0 ? 'left' : 'right';
}

/**
 * Work out the path of a Juke: a sharp sidestep of the given distance to the given side, mostly done in the first half, yawing towards it and back.
 * The ship ends facing the way it started. Shared by the engine, which flies it, and the helm's preview of it, so that they agree.
 */
export function calculateJukePath(start: Position, side: ManeuverSide, distance: number): MomentumManeuverKeyframe[] {
    const sign = side === 'left' ? 1 : -1;
    const stepX = sign * -Math.sin(start.angle) * distance;
    const stepY = sign * -Math.cos(start.angle) * distance;

    return [
        { time: 0, x: start.x, y: start.y, angle: start.angle },
        { time: jukeDuration * 0.4, x: start.x + stepX * 0.75, y: start.y + stepY * 0.75, angle: clampAngle(start.angle + sign * jukeYaw) },
        { time: jukeDuration, x: start.x + stepX, y: start.y + stepY, angle: start.angle },
    ];
}
