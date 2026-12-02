import { Position } from '../../space/types/Position';
import { Vector2D } from '../../space/types/Vector2D';
import { clampAngle, determineAngle, distance, getAnglesBetween, getTurnBetween, getVectorsBetween, perpendicular, unit } from '../../space/utils/vectors';
import { CardMotionPath, LocationTargetCardDefinition } from '../types/CardDefinition';
import { calculateFacingAngle } from './calculateFacingAngle';

/** A point on a motion path: where the ship is, which way it faces, and when, in milliseconds after the maneuver starts. */
export type MotionPathKeyframe = Position & {
    time: number;
};

export type MotionPathOptions = {
    /** Scales how fast the ship moves (Momentum, and helm power above the card's cost). 1 if not given. It doesn't change the route's shape. */
    speedMultiplier?: number;
    /** Scales how fast the ship turns on the spot before it sets off (helm power above the card's cost). 1 if not given. */
    turnMultiplier?: number;
    /** Where the hostile ship closest to the ship is when the maneuver starts, if there is one. Broadside turns side-on towards it, Slingshot swings round it, and Sweep finishes facing it. */
    hostilePosition?: Vector2D | null;
};

/**
 * A point on the route, with how far the ship has travelled to reach it. The first is where it starts.
 * Routes flown at a steady speed are timed by that distance. One whose speed changes gives the time it reaches each point instead,
 * in milliseconds after it starts moving, at the card's base speed.
 */
type RoutePoint = Position & {
    travelled: number;
    time?: number;
};

type Route = {
    points: RoutePoint[];
    /** The angle to rotate to, in place, before moving, if the route starts by doing that. */
    rotateTo?: number;
};

/** The distance between samples along curved routes, in world units. */
const sampleSpacing = 0.25;

/** The angle between samples round the arcs of a route, in radians. */
const arcSampleAngle = Math.PI / 18;

/** The most time between samples along a route whose speed changes, in seconds. */
const underwaySampleInterval = 0.25;

/** How far a ship that leaves some of its first turn to do while moving takes to finish it, in world units (or half the route, if that's shorter). */
const turnWhileMovingDistance = 1.5;

/**
 * The time between the keyframes a maneuver is flown with, in milliseconds. The engine curves smoothly between keyframes, but can only keep the ship
 * at a steady speed when they're close together and evenly spaced, so a route is laid out as a smooth curve, then given keyframes this often along it.
 */
const keyframeInterval = 150;

/** How many points each stretch of a route is split into, to lay it out as a smooth curve. */
const curveSubdivisions = 10;

/** The longest a ship takes to get up to speed when it sets off, and to slow to a stop when it arrives, in milliseconds (or a third of the move, if shorter). */
const maxEaseTime = 600;

function smoothStep(fraction: number) {
    const x = Math.max(0, Math.min(1, fraction));
    return x * x * (3 - 2 * x);
}

/** An angle, a fraction of the way through a turn of the given size. */
function turned(from: number, turn: number, fraction: number) {
    return clampAngle(from + turn * fraction);
}

/**
 * Calculate where a ship playing a location card will be, and which way it will face, throughout its maneuver.
 * Used by both the engine, to fly the ship, and the helm's path preview, so the two always agree.
 *
 * Positive angles turn left (anticlockwise), and "right" below means the right of the direction of travel.
 *
 * @param start Where the ship is, and which way it faces, when the maneuver starts.
 * @returns The keyframes of the motion, the first being the start, or null if the target is outside the distance limits of the card.
 */
export function calculateMotionPath(
    start: Position,
    cardDefinition: LocationTargetCardDefinition,
    target: Vector2D,
    options: MotionPathOptions = {}
): MotionPathKeyframe[] | null {
    const totalDistance = distance(start, target);

    if (cardDefinition.minDistance !== undefined && totalDistance < cardDefinition.minDistance) {
        return null;
    }
    if (cardDefinition.maxDistance !== undefined && totalDistance > cardDefinition.maxDistance) {
        return null;
    }
    if (cardDefinition.maxBearing !== undefined && totalDistance > 0.001
        && Math.abs(clampAngle(determineAngle(start, target) - start.angle)) > cardDefinition.maxBearing + 1e-6) {
        return null;
    }

    const keyframes: MotionPathKeyframe[] = [{ time: 0, x: start.x, y: start.y, angle: start.angle }];
    const route = planRoute(start, cardDefinition, target, totalDistance, options);
    if (!route) {
        return null;
    }

    // Some of the turn before moving can be left to do on the move: the ship turns on the spot for the rest, then finishes the turn over the start of the route.
    if (route.rotateTo !== undefined && cardDefinition.turnWhileMoving) {
        const fullTurn = getTurnBetween(start.angle, route.rotateTo, cardDefinition.turnDirection);
        const leftOver = Math.sign(fullTurn) * Math.min(Math.abs(fullTurn), cardDefinition.turnWhileMoving);
        const routeLength = route.points[route.points.length - 1].travelled;
        const blendDistance = Math.min(turnWhileMovingDistance, routeLength / 2);

        if (Math.abs(leftOver) > 0.001 && blendDistance > 0.001) {
            // Make sure there's a point where the turn is finished, so it isn't spread over the whole of a long straight leg.
            const after = route.points.findIndex(point => point.travelled >= blendDistance);
            if (after > 0 && route.points[after].travelled > blendDistance + 1e-6) {
                const before = route.points[after - 1];
                const next = route.points[after];
                const fraction = (blendDistance - before.travelled) / (next.travelled - before.travelled);
                route.points.splice(after, 0, {
                    x: before.x + (next.x - before.x) * fraction,
                    y: before.y + (next.y - before.y) * fraction,
                    angle: turned(before.angle, getTurnBetween(before.angle, next.angle), fraction),
                    travelled: blendDistance,
                });
            }

            route.rotateTo = clampAngle(route.rotateTo - leftOver);
            route.points = route.points.map(point => point.travelled >= blendDistance
                ? point
                : { ...point, angle: clampAngle(point.angle - leftOver * (1 - smoothStep(point.travelled / blendDistance))) });
        }
    }

    // Turning on the spot eases in and out, so the ship comes smoothly to rest facing the way it's about to set off. It's kept to the same time.
    let time = 0;
    if (route.rotateTo !== undefined && cardDefinition.baseRotationSpeed > 0) {
        const turn = getTurnBetween(start.angle, route.rotateTo, cardDefinition.turnDirection);

        if (Math.abs(turn) > 0.001) {
            time = (Math.abs(turn) / Math.PI / cardDefinition.baseRotationSpeed) * 4000 / (options.turnMultiplier ?? 1); // 4 seconds to rotate 180 degrees, before the turn multiplier.

            // Plenty of steps, each well under half a turn, so none of them can be flown the short way round instead.
            const steps = Math.max(2, Math.ceil(time / keyframeInterval));
            for (let step = 1; step <= steps; step++) {
                keyframes.push({
                    time: time * step / steps,
                    x: start.x,
                    y: start.y,
                    angle: step === steps ? route.rotateTo : clampAngle(start.angle + turn * smoothStep(step / steps)),
                });
            }
        }
    }

    const speed = cardDefinition.baseSpeed * (options.speedMultiplier ?? 1);
    if (totalDistance > 0.001 && speed > 0) {
        // A route that times itself is sped up or slowed down as a whole, so its shape doesn't change with the speed (and matches the helm's preview, which doesn't know it).
        const timedPoints = route.points.map(point => ({
            ...point,
            time: point.time !== undefined ? point.time / (options.speedMultiplier ?? 1) : point.travelled / speed * 1000,
        }));
        keyframes.push(...flyRoute(timedPoints, time));
    }

    return keyframes;
}

/** A point on a route laid out as a smooth curve, with the time it's reached, in milliseconds after the ship starts moving. */
type CurvePoint = Position & { time: number };

/**
 * One coordinate of a point on a centripetal Catmull-Rom curve through four points, the given fraction of the way between the middle two:
 * the same curve the engine flies a ship along between keyframes, and the helm draws a path along.
 */
function curveCoordinate(value0: number, value1: number, value2: number, value3: number, t01: number, t12: number, t23: number, fraction: number) {
    const m1 = value2 - value1 + t12 * ((value1 - value0) / t01 - (value2 - value0) / (t01 + t12));
    const m2 = value2 - value1 + t12 * ((value3 - value2) / t23 - (value3 - value1) / (t12 + t23));
    const a = 2 * (value1 - value2) + m1 + m2;
    const b = -3 * (value1 - value2) - m1 - m1 - m2;
    return ((a * fraction + b) * fraction + m1) * fraction + value1;
}

/**
 * Lay a route out as a smooth curve through its points, finely enough to be followed in straight lines, each part of it timed by how far along its stretch it is.
 * The ship faces the way each point says, turning evenly between them.
 */
function traceRoute(points: (RoutePoint & { time: number })[]): CurvePoint[] {
    const curve: CurvePoint[] = [{ x: points[0].x, y: points[0].y, angle: points[0].angle, time: points[0].time }];

    for (let index = 0; index < points.length - 1; index++) {
        const p1 = points[index];
        const p2 = points[index + 1];
        const p0 = points[index - 1] ?? p1;
        const p3 = points[index + 2] ?? p2;
        const t01 = Math.max(Math.sqrt(distance(p0, p1)), 1e-8);
        const t12 = Math.max(Math.sqrt(distance(p1, p2)), 1e-8);
        const t23 = Math.max(Math.sqrt(distance(p2, p3)), 1e-8);

        // The shape of this stretch, then how far along it each part is, to time them by.
        const shape: Vector2D[] = [];
        for (let step = 1; step <= curveSubdivisions; step++) {
            const fraction = step / curveSubdivisions;
            shape.push(step === curveSubdivisions
                ? { x: p2.x, y: p2.y }
                : {
                    x: curveCoordinate(p0.x, p1.x, p2.x, p3.x, t01, t12, t23, fraction),
                    y: curveCoordinate(p0.y, p1.y, p2.y, p3.y, t01, t12, t23, fraction),
                });
        }

        const lengths = shape.map((point, step) => distance(step === 0 ? p1 : shape[step - 1], point));
        const length = lengths.reduce((sum, part) => sum + part, 0);
        const turn = getTurnBetween(p1.angle, p2.angle);
        let along = 0;

        shape.forEach((point, step) => {
            along += lengths[step];
            const fraction = length > 1e-9 ? along / length : (step + 1) / curveSubdivisions;
            curve.push({ x: point.x, y: point.y, angle: turned(p1.angle, turn, fraction), time: p1.time + (p2.time - p1.time) * fraction });
        });
    }

    return curve;
}

/**
 * How far into a move of the given length (in time) the ship would be by the given time, if it didn't have to get up to speed or slow to a stop,
 * for a ship that does: it eases in over the ease time, and out over the same time at the end, going a little faster in between to arrive at the same time.
 */
function easedTime(time: number, duration: number, ease: number) {
    if (ease <= 0) {
        return time;
    }

    const cruise = duration / (duration - ease);
    if (time <= ease) {
        return cruise * time * time / (2 * ease);
    }
    if (time >= duration - ease) {
        const left = duration - time;
        return duration - cruise * left * left / (2 * ease);
    }
    return cruise * ease / 2 + cruise * (time - ease);
}

/**
 * The keyframes for flying a timed route, starting at the given time: it's laid out as a smooth curve, then keyframes are put along it at short, even intervals,
 * so the engine flies it at the speed the route says, smoothly, rather than speeding up and slowing down between keyframes that are far apart.
 * The ship eases into the move from rest, and to a stop at the end of it, taking the same time overall.
 */
function flyRoute(points: (RoutePoint & { time: number })[], startTime: number): MotionPathKeyframe[] {
    const curve = traceRoute(points);
    const last = curve[curve.length - 1];
    const duration = last.time;
    if (duration <= 0) {
        return [{ time: startTime, x: last.x, y: last.y, angle: last.angle }];
    }

    const ease = Math.min(maxEaseTime, duration / 3);
    const steps = Math.max(1, Math.ceil(duration / keyframeInterval));
    const keyframes: MotionPathKeyframe[] = [];
    let index = 1;

    for (let step = 1; step <= steps; step++) {
        if (step === steps) {
            keyframes.push({ time: startTime + duration, x: last.x, y: last.y, angle: last.angle });
            break;
        }

        const time = duration * step / steps;
        const routeTime = easedTime(time, duration, ease);
        while (index < curve.length - 1 && curve[index].time < routeTime) {
            index++;
        }

        const from = curve[index - 1];
        const to = curve[index];
        const fraction = to.time > from.time ? (routeTime - from.time) / (to.time - from.time) : 1;
        keyframes.push({
            time: startTime + time,
            x: from.x + (to.x - from.x) * fraction,
            y: from.y + (to.y - from.y) * fraction,
            angle: turned(from.angle, getTurnBetween(from.angle, to.angle), fraction),
        });
    }

    return keyframes;
}

function planRoute(
    start: Position,
    cardDefinition: LocationTargetCardDefinition,
    target: Vector2D,
    totalDistance: number,
    options: MotionPathOptions
): Route | null {
    const path = cardDefinition.path;

    if (path && totalDistance > 0.001) {
        switch (path.shape) {
            case 'sweep':
                return planSweep(start, path, target, totalDistance, options.hostilePosition ?? null);
            case 'sharpTurn':
                return planSharpTurn(start, path, target);
            case 'slingshot':
                return options.hostilePosition ? planSlingshot(start, path, target, options.hostilePosition) : null;
            case 'broadside':
                return planBroadside(start, target, totalDistance, options.hostilePosition ?? null);
            case 'getUnderway':
                return planUnderway(start, path, target, cardDefinition.baseSpeed, cardDefinition.baseRotationSpeed);
        }
    }

    // Everything else faces the way the card says at each end, turning smoothly between them.
    let startAngle = calculateFacingAngle(cardDefinition.startFacing, start.angle, start, target);
    if (cardDefinition.startFacingOffset) {
        startAngle += cardDefinition.startFacingOffset;
    }

    let endAngle = calculateFacingAngle(cardDefinition.endFacing, start.angle, start, target);
    if (cardDefinition.endFacingOffset) {
        endAngle += cardDefinition.endFacingOffset;
    }

    const rotateTo = cardDefinition.startFacing !== undefined ? startAngle : undefined;

    if (path?.shape === 'zigZag' && totalDistance > 0.001) {
        return { points: planZigZag(start, path, target, totalDistance, startAngle, endAngle, cardDefinition.turnDirection), rotateTo };
    }

    return { points: planStraight(start, cardDefinition, target, totalDistance, startAngle, endAngle), rotateTo };
}

/** A straight line to the target, or a line with fixed lateral offsets at evenly spaced steps along it. */
function planStraight(
    start: Position,
    cardDefinition: LocationTargetCardDefinition,
    target: Vector2D,
    totalDistance: number,
    startAngle: number,
    endAngle: number
): RoutePoint[] {
    const offsets = cardDefinition.perpendicularPositionOffsets ?? [];
    const stepCount = offsets.length;
    const points: RoutePoint[] = [{ x: start.x, y: start.y, angle: startAngle, travelled: 0 }];

    if (stepCount > 0) {
        const stepAngles = getAnglesBetween(startAngle, endAngle, stepCount, cardDefinition.turnDirection);
        const stepLocations = getVectorsBetween(start, target, stepCount);
        const perpendicularUnit = perpendicular(unit(start, target));

        for (let stepIndex = 0; stepIndex < stepCount; stepIndex++) {
            // Offsets are scaled by total distance.
            const offset = offsets[stepIndex] * totalDistance;

            points.push({
                x: stepLocations[stepIndex].x + perpendicularUnit.x * offset,
                y: stepLocations[stepIndex].y + perpendicularUnit.y * offset,
                angle: stepAngles[stepIndex],
                travelled: totalDistance * (stepIndex + 1) / (stepCount + 1),
            });
        }
    }

    points.push({ x: target.x, y: target.y, angle: endAngle, travelled: totalDistance });
    return points;
}

/**
 * A sine of fixed wavelength, swinging from side to side of the line to the target, under an envelope that tapers to nothing at both ends.
 * So the path always starts and ends on the line, however many legs it has, and the number of legs changes smoothly with distance
 * without the path getting any wider.
 */
function planZigZag(
    start: Position,
    path: Extract<CardMotionPath, { shape: 'zigZag' }>,
    target: Vector2D,
    totalDistance: number,
    startAngle: number,
    endAngle: number,
    turnDirection: 'left' | 'right' | undefined
): RoutePoint[] {
    const along = unit(start, target);
    const right = perpendicular(along);
    const taperLength = Math.min(path.legLength, totalDistance / 2);
    const turn = getTurnBetween(startAngle, endAngle, turnDirection);

    // Enough samples to draw each leg smoothly.
    const sampleCount = Math.max(2, Math.ceil(totalDistance / (path.legLength / 4)));
    const points: RoutePoint[] = [{ x: start.x, y: start.y, angle: startAngle, travelled: 0 }];
    let travelled = 0;

    for (let index = 1; index <= sampleCount; index++) {
        const s = totalDistance * index / sampleCount;
        const envelope = smoothStep(Math.min(s, totalDistance - s) / taperLength);

        // The first leg goes left.
        const lateral = index === sampleCount ? 0 : -path.width * envelope * Math.sin(Math.PI * s / path.legLength);
        const previous = points[index - 1];
        const point = {
            x: start.x + along.x * s + right.x * lateral,
            y: start.y + along.y * s + right.y * lateral,
            angle: index === sampleCount ? endAngle : startAngle + turn * s / totalDistance,
            travelled: 0,
        };

        travelled += distance(previous, point);
        point.travelled = travelled;
        points.push(point);
    }

    return points;
}

/**
 * Starts facing to one side of the line to the target and turns the other way at a steady rate, until any last stretch (after the turn fraction) is straight.
 * It's built as if the target were wherever that heading profile ends up, then scaled and turned to fit the real target:
 * that keeps the shape the same however far away it is, and leaves the ship facing the way it is going on arrival.
 * If the path says so, and there is a hostile ship, the ship swings round over the end of the route to finish facing it instead, without the route changing.
 */
function planSweep(
    start: Position,
    path: Extract<CardMotionPath, { shape: 'sweep' }>,
    target: Vector2D,
    totalDistance: number,
    hostilePosition: Vector2D | null
): Route {
    const sign = path.turn === 'left' ? 1 : -1;
    const chordAngle = determineAngle(start, target);
    const stepCount = 24;

    // Heading relative to the line to the target, at a fraction of the way along the route: it turns at a steady rate, so the curve is an even arc.
    const headingAt = (fraction: number) => {
        const turnProgress = Math.min(1, fraction / path.turnFraction);
        return sign * (-path.startOffset + path.turnAngle * turnProgress);
    };

    // Integrate the route over a unit length, in terms of along the line and to the right of it.
    const raw = [{ along: 0, right: 0 }];
    for (let step = 0; step < stepCount; step++) {
        const heading = headingAt((step + 0.5) / stepCount);
        const previous = raw[step];
        raw.push({ along: previous.along + Math.cos(heading) / stepCount, right: previous.right - Math.sin(heading) / stepCount });
    }

    // Turn the end of the route (to the left) until it's straight along the line, and scale it to reach the target.
    const end = raw[stepCount];
    const drift = Math.atan2(end.right, end.along);
    const scale = totalDistance / Math.hypot(end.along, end.right);
    const along = unit(start, target);
    const right = perpendicular(along);

    const points = raw.map<RoutePoint>((point, step) => {
        const alongOffset = (point.along * Math.cos(drift) + point.right * Math.sin(drift)) * scale;
        const rightOffset = (-point.along * Math.sin(drift) + point.right * Math.cos(drift)) * scale;

        return {
            x: start.x + along.x * alongOffset + right.x * rightOffset,
            y: start.y + along.y * alongOffset + right.y * rightOffset,
            angle: clampAngle(chordAngle + headingAt(step / stepCount) + drift),
            travelled: step * scale / stepCount,
        };
    });

    // The last point is the target itself, not just very near it.
    points[stepCount].x = target.x;
    points[stepCount].y = target.y;

    // Swing round to face the hostile ship from the target, a little more at each point over the last part of the route. The route itself is as it was.
    const swingLength = path.faceHostileFraction ?? 0;
    if (swingLength > 0 && hostilePosition && distance(target, hostilePosition) > 0.001) {
        const finalAngle = determineAngle(target, hostilePosition);
        const swingStart = 1 - swingLength;

        points.forEach((point, step) => {
            const swing = smoothStep((step / stepCount - swingStart) / swingLength);
            if (swing > 0) {
                point.angle = turned(point.angle, getTurnBetween(point.angle, finalAngle), swing);
            }
        });
    }

    return { points, rotateTo: points[0].angle };
}

/** The point on a circle at which a ship flying round it is heading the given way, going round to the left (sign 1) or right (sign -1). */
function onArc(center: Vector2D, radius: number, sign: number, heading: number): Vector2D {
    // A ship faces along (cos, -sin) of its angle, so the centre of a circle it's turning round is off to that side of it.
    return { x: center.x + sign * radius * Math.sin(heading), y: center.y + sign * radius * Math.cos(heading) };
}

/**
 * Where a ship flying round a circle, to the left (sign 1) or right (sign -1), meets a straight line through the given point:
 * either joining the circle from a line that comes from the point ('in'), or leaving it on a line that goes to the point ('out').
 * Returns the heading there, or null if the point is inside the circle.
 */
function tangentHeading(center: Vector2D, radius: number, sign: number, point: Vector2D, way: 'in' | 'out'): number | null {
    const range = distance(center, point);
    if (range <= radius + 1e-6) {
        return null;
    }

    const toPoint = unit(center, point);
    const spread = Math.acos(radius / range);

    for (const side of [1, -1]) {
        const cos = Math.cos(side * spread);
        const sin = Math.sin(side * spread);
        const touch = { x: center.x + radius * (toPoint.x * cos - toPoint.y * sin), y: center.y + radius * (toPoint.x * sin + toPoint.y * cos) };

        // The heading of a ship at that point on the circle, going round the given way (see `onArc`), and whether that's along the line to (or from) the point.
        const heading = Math.atan2((touch.x - center.x) * sign, (touch.y - center.y) * sign);
        const lineHeading = way === 'in' ? determineAngle(point, touch) : determineAngle(touch, point);
        if (Math.abs(clampAngle(lineHeading - heading)) < 0.01) {
            return heading;
        }
    }

    return null;
}

/** Adds a point to a route, working out how far along it is from the last one. */
function addPoint(points: RoutePoint[], position: Vector2D, angle: number) {
    const previous = points[points.length - 1];
    points.push({ x: position.x, y: position.y, angle, travelled: previous.travelled + distance(previous, position) });
}

/** Adds points to a route round a circle to the left (sign 1) or right (sign -1), from one heading until it heads the other way, facing the way it goes. */
function addArc(points: RoutePoint[], center: Vector2D, radius: number, sign: number, fromHeading: number, toHeading: number) {
    const sweep = ((sign * (toHeading - fromHeading)) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const steps = Math.max(1, Math.ceil(sweep / arcSampleAngle));

    for (let step = 1; step <= steps; step++) {
        const heading = fromHeading + sign * sweep * step / steps;
        addPoint(points, onArc(center, radius, sign, heading), clampAngle(heading));
    }
}

/**
 * Flies straight on the way the ship faces, without turning first, for the lead distance, then turns hard onto the target and flies straight to it.
 * It turns towards whichever side the target is on. A target too close to the turn for its radius is turned to more tightly.
 */
function planSharpTurn(
    start: Position,
    path: Extract<CardMotionPath, { shape: 'sharpTurn' }>,
    target: Vector2D
): Route {
    const heading = start.angle;
    const turnPoint = { x: start.x + Math.cos(heading) * path.lead, y: start.y - Math.sin(heading) * path.lead };
    const points: RoutePoint[] = [{ x: start.x, y: start.y, angle: heading, travelled: 0 }];
    addPoint(points, turnPoint, heading);

    // Turn towards the side of the ship the target is on. Its left is along (-sin, -cos) of its angle.
    const leftness = (target.x - turnPoint.x) * -Math.sin(heading) + (target.y - turnPoint.y) * -Math.cos(heading);
    const sign = leftness >= 0 ? 1 : -1;

    for (let radius = path.radius; radius > 0.05; radius /= 2) {
        const center = { x: turnPoint.x + sign * radius * -Math.sin(heading), y: turnPoint.y + sign * radius * -Math.cos(heading) };
        const outHeading = tangentHeading(center, radius, sign, target, 'out');
        if (outHeading !== null) {
            addArc(points, center, radius, sign, heading, outHeading);
            addPoint(points, target, outHeading);
            return { points };
        }
    }

    // The target is right by the turning point: just go there.
    addPoint(points, target, determineAngle(turnPoint, target, heading));
    return { points };
}

/**
 * Flies at the closest hostile ship, round its far side, and out to the target, facing the way it goes throughout.
 * It goes round whichever way turns it towards the target, so the hostile ship is passed on the other side.
 * It swings round more tightly if the ship or the target are too close to the hostile ship for the radius, and can't be flown if they're right by it.
 */
function planSlingshot(
    start: Position,
    path: Extract<CardMotionPath, { shape: 'slingshot' }>,
    target: Vector2D,
    hostile: Vector2D
): Route | null {
    const radius = Math.min(path.radius, 0.6 * distance(start, hostile), 0.6 * distance(target, hostile));
    if (radius < 0.5) {
        return null;
    }

    const turn = clampAngle(determineAngle(hostile, target) - determineAngle(start, hostile));
    const sign = turn >= 0 ? 1 : -1;
    const inHeading = tangentHeading(hostile, radius, sign, start, 'in');
    const outHeading = tangentHeading(hostile, radius, sign, target, 'out');
    if (inHeading === null || outHeading === null) {
        return null;
    }

    const points: RoutePoint[] = [{ x: start.x, y: start.y, angle: inHeading, travelled: 0 }];
    addPoint(points, onArc(hostile, radius, sign, inHeading), inHeading);
    addArc(points, hostile, radius, sign, inHeading, outHeading);
    addPoint(points, target, outHeading);

    return { points, rotateTo: inHeading };
}

/**
 * Straight to the target, having turned to face it first: the ship pivots to be side-on to its direction of travel half way along, then straightens up again.
 * The guns only fire forwards, so it turns towards the closest hostile ship, to sweep them across whatever is to that side of the path.
 * With no hostile ship to go by (or one directly ahead or behind), it turns whichever way is less far from its current heading.
 */
function planBroadside(
    start: Position,
    target: Vector2D,
    totalDistance: number,
    hostilePosition: Vector2D | null
): Route {
    const chordAngle = determineAngle(start, target);
    let sign: 1 | -1 | undefined;

    if (hostilePosition) {
        const bearing = clampAngle(determineAngle(start, hostilePosition) - chordAngle);
        if (Math.abs(bearing) > 0.01 && Math.abs(bearing) < Math.PI - 0.01) {
            sign = bearing > 0 ? 1 : -1;
        }
    }

    if (sign === undefined) {
        const leftTurn = Math.abs(getTurnBetween(start.angle, chordAngle + Math.PI / 2));
        const rightTurn = Math.abs(getTurnBetween(start.angle, chordAngle - Math.PI / 2));
        sign = leftTurn <= rightTurn + 1e-6 ? 1 : -1;
    }

    const sideOn = clampAngle(chordAngle + sign * Math.PI / 2);
    const turnToSide = getTurnBetween(chordAngle, sideOn);
    const turnBack = getTurnBetween(sideOn, chordAngle);
    const stepCount = Math.max(8, Math.ceil(totalDistance / (sampleSpacing * 2)));

    const points: RoutePoint[] = [];
    for (let step = 0; step <= stepCount; step++) {
        const fraction = step / stepCount;
        const angle = step === stepCount ? chordAngle
            : fraction < 0.5 ? turned(chordAngle, turnToSide, smoothStep(fraction * 2))
                : turned(sideOn, turnBack, smoothStep((fraction - 0.5) * 2));

        points.push({
            x: step === stepCount ? target.x : start.x + (target.x - start.x) * fraction,
            y: step === stepCount ? target.y : start.y + (target.y - start.y) * fraction,
            angle,
            travelled: totalDistance * fraction,
        });
    }

    return { points, rotateTo: chordAngle };
}

/** The time between steps when working out a route by flying it, in seconds. */
const underwayTimeStep = 0.05;

/** The longest a ship getting under way is flown for, step by step, before just going straight to the target, in seconds. Nothing should take this long. */
const underwayTimeLimit = 600;

/**
 * How tightly a ship getting under way turns, at most, compared with a turn that would only just reach a target to the side of it:
 * it slows down enough to turn this much more tightly than that, so it's on course with some way still to go, rather than circling the target.
 */
const underwayTurnSlack = 0.6;

/** How sharply a ship getting under way holds back its speed until it's on course: the higher, the slower it goes while it's still turning. */
const underwayCourseSharpness = 6;

/**
 * Gets under way the way the ship is facing, without turning on the spot first, turning towards the target as fast as the card allows, and flies straight to it once it's on course.
 * It sets off slowly, picking up speed as it comes round onto the target (no faster than it can accelerate), so it turns tightly at first and doesn't swing wide to reach a target behind it.
 * When the target is close to one side, it slows down enough to turn inside it, rather than circling round it.
 * The route is worked out by flying it in small steps, and gives the time it reaches each point, as its speed changes.
 */
function planUnderway(
    start: Position,
    path: Extract<CardMotionPath, { shape: 'getUnderway' }>,
    target: Vector2D,
    baseSpeed: number,
    baseRotationSpeed: number
): Route {
    const points: RoutePoint[] = [{ x: start.x, y: start.y, angle: start.angle, travelled: 0, time: 0 }];
    if (baseSpeed <= 0) {
        return { points: [...points, { x: target.x, y: target.y, angle: start.angle, travelled: distance(start, target), time: 0 }] };
    }

    const turnRate = baseRotationSpeed * Math.PI / 4; // A rotation speed of 1 is 180 degrees in 4 seconds.
    const startSpeed = baseSpeed * path.startSpeed;
    const acceleration = path.accelerationTime > 0 ? (baseSpeed - startSpeed) / path.accelerationTime : Infinity;

    let x = start.x;
    let y = start.y;
    let heading = start.angle;
    let speed = startSpeed;
    let time = 0;
    let travelled = 0;
    let lastSampleAngle = start.angle;
    let lastSampleTime = 0;

    const finish = (timeToTarget: number) => {
        const remaining = Math.hypot(target.x - x, target.y - y);
        points.push({ x: target.x, y: target.y, angle: heading, travelled: travelled + remaining, time: (time + timeToTarget) * 1000 });
        return { points };
    };

    while (time < underwayTimeLimit) {
        const dx = target.x - x;
        const dy = target.y - y;
        const range = Math.hypot(dx, dy);
        const error = clampAngle(determineAngle({ x, y }, target, heading) - heading);
        const onCourse = Math.abs(error) < 1e-6;

        // Once it's on course at full speed, the rest is a straight line.
        if (onCourse && speed >= baseSpeed - 1e-9) {
            return finish(range / baseSpeed);
        }

        // It speeds up as it comes round onto the target, to full speed once it's heading at it, and can't go faster than would let it turn inside the target.
        // A ship's left is along (-sin, -cos) of its angle, and the tightest it turns at a speed is that speed over its turn rate.
        // It only picks up much speed once it's nearly on course, so it turns tightly, and doesn't end up having turned much past where the target first was.
        const wanted = startSpeed + (baseSpeed - startSpeed) * Math.max(0, Math.cos(error)) ** underwayCourseSharpness;
        const sideways = Math.abs(dx * -Math.sin(heading) + dy * -Math.cos(heading));
        const turnable = sideways > 1e-9 ? underwayTurnSlack * turnRate * range * range / (2 * sideways) : Infinity;
        speed = Math.min(wanted, turnable, speed + acceleration * underwayTimeStep);

        // Turn towards it, then move on the way it now faces.
        heading = clampAngle(heading + Math.sign(error) * Math.min(Math.abs(error), turnRate * underwayTimeStep));
        const step = speed * underwayTimeStep;
        if (step >= range) {
            return finish(range / speed);
        }

        x += Math.cos(heading) * step;
        y -= Math.sin(heading) * step;
        travelled += step;
        time += underwayTimeStep;

        // Enough points to draw the curve smoothly, and to keep its timing as its speed changes.
        if (Math.abs(getTurnBetween(lastSampleAngle, heading)) >= arcSampleAngle || time - lastSampleTime >= underwaySampleInterval - 1e-6) {
            points.push({ x, y, angle: heading, travelled, time: time * 1000 });
            lastSampleAngle = heading;
            lastSampleTime = time;
        }
    }

    return finish(Math.hypot(target.x - x, target.y - y) / baseSpeed);
}
