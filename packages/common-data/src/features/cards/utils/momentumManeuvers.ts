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

/** How long a Snap Roll takes, in milliseconds. */
export const snapRollDuration = 700;

/** How fast a ship has to be going, in units a second, for a Snap Roll to be across its direction of travel rather than across the way it faces. */
const snapRollMinSpeed = 0.1;

/** The number of steps a Snap Roll's path is laid out in. It's smoothed between them, so this only needs to be enough for the ship to keep to an even pace. */
const snapRollSteps = 5;

/**
 * Work out the path of a Snap Roll: a quick roll the given distance to one side, across the ship's direction of travel (or across the way it faces, if it's hardly moving),
 * to whichever side is away from the given point, easing in and out and keeping the ship facing as it was throughout.
 * Unlike a Juke, which steps to the side the ship faces, it's across the way the ship is going, and the ship doesn't yaw.
 * Shared by the engine, which flies it, and the helm's preview of it, so that they agree.
 *
 * @param velocity How the ship is moving just now, in units a second.
 * @param away Where to go away from, if anywhere: the nearest hostile ship. It goes to the starboard side if there's no point, or it's dead ahead or behind.
 */
export function calculateSnapRollPath(start: Position, velocity: Vector2D, away: Vector2D | null | undefined, distance: number): MomentumManeuverKeyframe[] {
    // The way the ship is going (a ship points along (cos, -sin) of its angle), or the way it faces if it isn't going anywhere.
    const speed = Math.hypot(velocity.x, velocity.y);
    const heading = speed > snapRollMinSpeed
        ? { x: velocity.x / speed, y: velocity.y / speed }
        : { x: Math.cos(start.angle), y: -Math.sin(start.angle) };

    // Which side of that heading the point is on: its left is along (y, -x).
    const left = { x: heading.y, y: -heading.x };
    const leftness = away ? (away.x - start.x) * left.x + (away.y - start.y) * left.y : 0;
    const sign = leftness < 0 ? 1 : -1;

    const path: MomentumManeuverKeyframe[] = [];
    for (let step = 0; step <= snapRollSteps; step++) {
        const fraction = step / snapRollSteps;
        const eased = fraction * fraction * (3 - 2 * fraction);
        path.push({
            time: snapRollDuration * fraction,
            x: start.x + left.x * sign * distance * eased,
            y: start.y + left.y * sign * distance * eased,
            angle: start.angle,
        });
    }

    return path;
}
