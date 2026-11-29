import { MotionPathKeyframe } from 'common-data/features/cards/utils/calculateMotionPath';
import { ObjectAppearance } from 'common-data/features/space/types/ObjectAppearance';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { clampAngle, determineAngle, distance } from 'common-data/features/space/utils/vectors';
import { drawObject } from 'common-ui/features/spacemap/utils/drawObject';
import type { ShipMapStyle } from 'common-ui/objects/mapSvg';

/** How to draw the ship that flies a path, part way along it. */
export type PartWayShip = {
    appearance: ObjectAppearance;
    shipStyle?: ShipMapStyle;
};

const PATH_COLOR = 'oklch(80% 0.22 200 / 0.75)';
const ARROWHEAD_COLOR = 'oklch(80% 0.22 200)';

// Number of intermediate points to draw between each pair of keyframes for smooth curves
const CURVE_SEGMENTS = 10;

/**
 * Interpolate a single coordinate using Catmull-Rom spline with precomputed t values.
 * The t values are based on 2D Euclidean distances for consistent curvature.
 */
function catmullRomInterpolateCoord(
    val0: number,
    val1: number,
    val2: number,
    val3: number,
    t01: number,
    t12: number,
    t23: number,
    fraction: number
): number {
    const m1 = val2 - val1 + t12 * ((val1 - val0) / t01 - (val2 - val0) / (t01 + t12));
    const m2 = val2 - val1 + t12 * ((val3 - val2) / t23 - (val3 - val1) / (t12 + t23));

    const a = 2 * (val1 - val2) + m1 + m2;
    const b = -3 * (val1 - val2) - m1 - m1 - m2;
    const c = m1;

    return a * fraction * fraction * fraction
        + b * fraction * fraction
        + c * fraction
        + val1;
}

/**
 * Get an interpolated point along the path between keyframes using centripetal Catmull-Rom.
 * Uses 2D Euclidean distance for parameterization to ensure consistent curvature at all angles.
 */
function getInterpolatedPoint(
    keyframes: readonly MotionPathKeyframe[],
    segmentIndex: number,
    fraction: number
): Vector2D {
    const k1 = keyframes[segmentIndex];
    const k2 = keyframes[segmentIndex + 1];

    // Handle edge cases: duplicate first/last points if at boundaries
    const k0 = keyframes[segmentIndex - 1] ?? k1;
    const k3 = keyframes[segmentIndex + 2] ?? k2;

    // Calculate t values using 2D Euclidean distance (exponent 0.5 = centripetal)
    // Use minimum value to avoid division by zero for coincident points
    const t01 = Math.max(Math.pow(distance(k0, k1), 0.5), 0.00000001);
    const t12 = Math.max(Math.pow(distance(k1, k2), 0.5), 0.00000001);
    const t23 = Math.max(Math.pow(distance(k2, k3), 0.5), 0.00000001);

    return {
        x: catmullRomInterpolateCoord(k0.x, k1.x, k2.x, k3.x, t01, t12, t23, fraction),
        y: catmullRomInterpolateCoord(k0.y, k1.y, k2.y, k3.y, t01, t12, t23, fraction),
    };
}

/**
 * Draw a motion path preview on the canvas.
 * Shows the path the ship will take with arrowheads at each keyframe
 * indicating the facing direction.
 *
 * @param ctx - Canvas rendering context (already transformed to world coordinates)
 * @param keyframes - Array of keyframes defining the motion path
 * @param pixelSize - Size of one pixel in world units (for consistent line widths)
 * @param ship - The ship flying it, to draw part way along if it will be facing well off the way it's going there.
 */
export function drawMotionPath(
    ctx: CanvasRenderingContext2D,
    keyframes: readonly MotionPathKeyframe[],
    pixelSize: number,
    ship?: PartWayShip
): void {
    if (keyframes.length < 2) {
        return;
    }

    const lineWidth = pixelSize * 5;
    const arrowSize = 0.7; // Size of arrowhead in world units
    const arrowSpacing = 1.5; // Minimum distance between arrowheads in world units

    // Draw the path line with smooth curves
    ctx.strokeStyle = PATH_COLOR;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(keyframes[0].x, keyframes[0].y);

    // For each segment between keyframes, draw interpolated curve points
    for (let i = 0; i < keyframes.length - 1; i++) {
        for (let s = 1; s <= CURVE_SEGMENTS; s++) {
            const fraction = s / CURVE_SEGMENTS;
            const point = getInterpolatedPoint(keyframes, i, fraction);
            ctx.lineTo(point.x, point.y);
        }
    }

    ctx.stroke();

    // Draw arrowheads at each keyframe (except the first, which is the current position)
    ctx.fillStyle = ARROWHEAD_COLOR;

    // Paths are sampled densely to be smooth, so only mark the facing every so often, and at the end.
    let lastMarked: Vector2D = keyframes[0];
    for (let i = 1; i < keyframes.length; i++) {
        if (i % arrowheadEvery !== 0 && i !== keyframes.length - 1) {
            continue;
        }

        const keyframe = keyframes[i];
        const isEnd = i === keyframes.length - 1;
        const movedSinceMark = distance(lastMarked, keyframe);

        // A ship turning on the spot has no distance between keyframes, but still wants marking now and then.
        const isTurnMark = movedSinceMark < 0.001 && Math.abs(keyframe.angle - keyframes[i - 1].angle) > 0.5;

        if (movedSinceMark >= arrowSpacing || isTurnMark || isEnd) {
            drawArrowhead(ctx, keyframe.x, keyframe.y, keyframe.angle, arrowSize);
            lastMarked = keyframe;
        }
    }

    if (ship) {
        drawShipPartWay(ctx, keyframes, ship);
    }
}

/** How see-through the ship drawn part way along a path is. */
const partWayShipAlpha = 0.8;

/** How much bigger than the ship itself the ship drawn part way along a path is, so it stands out among the arrowheads. */
const partWayShipScale = 1.3;

/** How far off the way it's going a ship has to be facing, part way along a path, for that ship to be drawn there, in radians. */
const partWayShipMinTurn = 20 * Math.PI / 180;

/**
 * Draw the ship, faded, half way along the path, facing the way it will then, if that's noticeably off the way it's going there.
 * Arrowheads alone read as the way the path goes, so this makes a maneuver that turns the ship away from its direction of travel (like Broadside) plain.
 */
function drawShipPartWay(ctx: CanvasRenderingContext2D, keyframes: readonly MotionPathKeyframe[], ship: PartWayShip) {
    // Find the point half way along the path, by distance, and the way the path goes there.
    const lengths = keyframes.slice(1).map((keyframe, index) => distance(keyframes[index], keyframe));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    if (total < 0.001) {
        return;
    }

    let remaining = total / 2;
    let index = 0;
    while (index < lengths.length - 1 && remaining > lengths[index]) {
        remaining -= lengths[index];
        index++;
    }

    const from = keyframes[index];
    const to = keyframes[index + 1];
    const fraction = lengths[index] > 0 ? remaining / lengths[index] : 0;
    const x = from.x + (to.x - from.x) * fraction;
    const y = from.y + (to.y - from.y) * fraction;
    const facing = from.angle + clampAngle(to.angle - from.angle) * fraction;
    const travelling = determineAngle(from, to, facing);

    if (Math.abs(clampAngle(facing - travelling)) < partWayShipMinTurn) {
        return;
    }

    ctx.save();
    ctx.globalAlpha *= partWayShipAlpha;
    ctx.translate(x, y);
    ctx.rotate(-facing);
    ctx.scale(partWayShipScale, partWayShipScale);
    drawObject(ctx, ship.appearance, RelationshipType.Self, ship.shipStyle);
    ctx.restore();
}

/**
 * Draw an arrowhead pointing in a specific direction.
 * The arrowhead points in the direction the ship is facing.
 *
 * @param ctx - Canvas rendering context
 * @param x - X position of the arrowhead center
 * @param y - Y position of the arrowhead center
 * @param angle - Angle the arrowhead should point (in radians, 0 = right)
 * @param size - Size of the arrowhead
 */
function drawArrowhead(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    size: number
): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-angle); // Negative because canvas Y is inverted from our coordinate system

    // Draw a chevron/arrow shape pointing right (angle 0)
    ctx.beginPath();
    ctx.moveTo(size * 0.6, 0); // Tip of arrow
    ctx.lineTo(-size * 0.4, size * 0.4); // Bottom-left
    ctx.lineTo(-size * 0.2, 0); // Inner back
    ctx.lineTo(-size * 0.4, -size * 0.4); // Top-left
    ctx.closePath();
    ctx.fill();

    ctx.restore();
}
