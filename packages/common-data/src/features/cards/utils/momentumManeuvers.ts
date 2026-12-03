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
export const snapRollDuration = 900;

/** How fast a ship has to be going, in units a second, for a Snap Roll to flip it round to face back along its direction of travel rather than back the way it faces. */
const snapRollMinSpeed = 0.1;

/** The number of steps a Snap Roll's path is laid out in. It's smoothed between them, so this only needs to be enough for the ship to keep to an even pace. */
const snapRollSteps = 8;

/**
 * Work out the path of a Snap Roll: the ship flips round to face back the way it's going (or the way it faced, if it's hardly moving), while sliding on in that direction,
 * slowing to a stop: it carries on at the speed it was going, but no further than the given distance. So it can shoot back at whatever it's leaving behind.
 * It turns through whichever side the given point is on, so its nose swings past the nearest hostile ship rather than away from it, if it's to one side.
 * Unlike a Juke, which steps aside, it carries on the way the ship was going. Shared by the engine, which flies it, and the helm's preview of it, so that they agree.
 *
 * @param velocity How the ship is moving just now, in units a second.
 * @param towards Which side to turn through, if either: the nearest hostile ship. It turns to starboard if there's no point, or it's dead ahead or behind.
 */
export function calculateSnapRollPath(start: Position, velocity: Vector2D, towards: Vector2D | null | undefined, distance: number): MomentumManeuverKeyframe[] {
    // The way the ship is going (a ship points along (cos, -sin) of its angle), or the way it faces if it isn't going anywhere.
    const speed = Math.hypot(velocity.x, velocity.y);
    const moving = speed > snapRollMinSpeed;
    const heading = moving
        ? { x: velocity.x / speed, y: velocity.y / speed }
        : { x: Math.cos(start.angle), y: -Math.sin(start.angle) };

    // Slowing evenly to a stop from the speed it's going covers half the distance it would have at that speed.
    const slide = moving ? Math.min(distance, speed * snapRollDuration / 1000 / 2) : 0;

    // Facing back along the heading, as a ship's angle. A ship's left is along (-sin, -cos) of its angle, and turning left adds to its angle.
    const endAngle = Math.atan2(heading.y, -heading.x);
    const leftness = towards ? (towards.x - start.x) * -Math.sin(start.angle) + (towards.y - start.y) * -Math.cos(start.angle) : 0;
    const turnLeft = leftness > 0;
    let turn = clampAngle(endAngle - start.angle);
    if (turnLeft && turn < 0) {
        turn += Math.PI * 2;
    } else if (!turnLeft && turn > 0) {
        turn -= Math.PI * 2;
    }

    const path: MomentumManeuverKeyframe[] = [];
    for (let step = 0; step <= snapRollSteps; step++) {
        const fraction = step / snapRollSteps;
        const slid = 1 - (1 - fraction) * (1 - fraction);
        const turned = fraction * fraction * (3 - 2 * fraction);
        path.push({
            time: snapRollDuration * fraction,
            x: start.x + heading.x * slide * slid,
            y: start.y + heading.y * slide * slid,
            angle: clampAngle(start.angle + turn * turned),
        });
    }

    return path;
}
