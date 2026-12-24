import { ObjectAppearance } from 'common-data/features/space/types/ObjectAppearance';
import { Position } from 'common-data/features/space/types/Position';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { getSvgBitmap } from 'common-ui/features/spacemap/utils/svgBitmapCache';
import { litShipColor } from './objectTracker';

/** How many directions to find the edge of a hull in. */
const directionCount = 120;

/** How far either side of a line out from the center to look for the hull, in world units. */
const searchBand = 0.06;

type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>;

function getDirectionIndex(direction: number) {
    const index = Math.round(direction / (Math.PI * 2) * directionCount) % directionCount;
    return index < 0 ? index + directionCount : index;
}

/**
 * How far from the center the outermost part of a ship's hull is, in each direction, in a drawing that spans -1 to 1.
 * It's zero in any direction with no hull at all. Directions are evenly spaced, clockwise on screen, starting from the right.
 * A gap in the hull is only looked into if there's nothing beyond it, so a notch at the back gives the inside of the notch,
 * but a gap between a ship's main hull and its outrigger gives the outside of the outrigger.
 */
export function findHullEdges({ data, width, height }: Pixels): number[] {
    const edges = new Array<number>(directionCount).fill(0);
    const directions = edges.map((_, i) => {
        const angle = i / directionCount * Math.PI * 2;
        return { x: Math.cos(angle), y: Math.sin(angle) };
    });

    for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
            if (data[(row * width + column) * 4 + 3] <= 127) {
                continue;
            }

            const x = (column + 0.5) / width * 2 - 1;
            const y = (row + 0.5) / height * 2 - 1;

            for (let i = 0; i < directionCount; i++) {
                const direction = directions[i];
                const along = x * direction.x + y * direction.y;

                if (along > edges[i] && Math.abs(x * direction.y - y * direction.x) <= searchBand) {
                    edges[i] = along;
                }
            }
        }
    }

    return edges;
}

/** The hull edges of each design. Finding them means reading its drawing's pixels, so that's only done once for each. */
const hullEdges = new Map<ObjectAppearance, number[]>();

function getHullEdges(appearance: ObjectAppearance) {
    const known = hullEdges.get(appearance);

    if (known) {
        return known;
    }

    // Any colors would do, but the tracker has already loaded these.
    const bitmap = getSvgBitmap(appearance, litShipColor, litShipColor);

    if (!bitmap) {
        return undefined;
    }

    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);

    const edges = findHullEdges(ctx.getImageData(0, 0, bitmap.width, bitmap.height));
    hullEdges.set(appearance, edges);
    return edges;
}

/**
 * How far from its center the edge of a ship's hull is, in a direction relative to its drawing, which faces right: zero is its nose, and pi is its back.
 * Gives the default if there's no hull that way, or its drawing hasn't loaded yet.
 */
export function getHullDistance(appearance: ObjectAppearance, direction: number, defaultDistance: number) {
    return getHullEdges(appearance)?.[getDirectionIndex(direction)] || defaultDistance;
}

/**
 * The point on the edge of a ship's hull that's in the given direction (on screen) from its center.
 * This is relative to its drawing, so it can be remembered while the ship moves and turns: use `getPointOnShip` to find where it is.
 */
export function findHullPoint(ship: Position & { appearance: ObjectAppearance }, direction: number, defaultDistance: number): Vector2D {
    const shipDirection = direction + ship.angle;
    const distance = getHullDistance(ship.appearance, shipDirection, defaultDistance);

    return { x: Math.cos(shipDirection) * distance, y: Math.sin(shipDirection) * distance };
}

/** Where a point relative to a ship's drawing currently is. */
export function getPointOnShip(ship: Position, point: Vector2D): Vector2D {
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);

    return {
        x: ship.x + point.x * cos + point.y * sin,
        y: ship.y - point.x * sin + point.y * cos,
    };
}
