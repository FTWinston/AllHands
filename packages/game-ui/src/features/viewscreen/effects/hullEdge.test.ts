import { describe, expect, it, vi } from 'vitest';
import { findHullEdges, findHullPoint, getPointOnShip } from './hullEdge';

// There's nothing here to load drawings with.
vi.mock('common-ui/features/spacemap/utils/svgBitmapCache', () => ({ getSvgBitmap: () => undefined }));

const size = 64;

/** A drawing with the given rectangles filled in, each as left, top, right and bottom, in a drawing that spans -1 to 1. */
function makePixels(...rectangles: Array<[number, number, number, number]>) {
    const data = new Uint8ClampedArray(size * size * 4);

    for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
            const x = (column + 0.5) / size * 2 - 1;
            const y = (row + 0.5) / size * 2 - 1;

            if (rectangles.some(([left, top, right, bottom]) => x > left && x < right && y > top && y < bottom)) {
                data[(row * size + column) * 4 + 3] = 255;
            }
        }
    }

    return { data, width: size, height: size };
}

/** The edges to the right, bottom, left and top of a drawing. */
function findSides(pixels: ReturnType<typeof makePixels>) {
    const edges = findHullEdges(pixels);
    return [0, 1, 2, 3].map(quarter => edges[quarter * edges.length / 4]);
}

function expectSides(pixels: ReturnType<typeof makePixels>, expected: number[]) {
    findSides(pixels).forEach((distance, i) => expect(Math.abs(distance - expected[i])).toBeLessThan(0.04));
}

describe('findHullEdges', () => {
    it('finds how far the hull goes in each direction', () => {
        expectSides(makePixels([-0.5, -0.2, 0.9, 0.3]), [0.9, 0.3, 0.5, 0.2]);
    });

    it('finds the outside of an outrigger, past the gap between it and the main hull', () => {
        expectSides(makePixels([-0.8, -0.1, 0.8, 0.1], [-0.4, 0.5, 0.4, 0.6]), [0.8, 0.6, 0.8, 0.1]);
    });

    it('finds the inside of a notch in the back', () => {
        expectSides(makePixels([-0.3, -0.5, 0.8, 0.5], [-0.8, -0.5, -0.3, -0.3], [-0.8, 0.3, -0.3, 0.5]), [0.8, 0.5, 0.3, 0.5]);
    });

    it('ignores faint pixels, such as antialiased edges', () => {
        const pixels = makePixels([-0.5, -0.5, 0.5, 0.5]);
        pixels.data[(size / 2 * size + size - 1) * 4 + 3] = 40;

        expectSides(pixels, [0.5, 0.5, 0.5, 0.5]);
    });

    it('gives zero in a direction with no hull', () => {
        expect(findSides(makePixels([-0.8, -0.5, -0.3, 0.5]))[0]).toBe(0);
    });
});

describe('getPointOnShip', () => {
    const nose = { x: 1, y: 0 };

    it('puts the nose the way the ship is facing, where a positive angle is anticlockwise on screen', () => {
        const point = getPointOnShip({ x: 5, y: 5, angle: Math.PI / 2 }, nose);

        expect(point.x).toBeCloseTo(5);
        expect(point.y).toBeCloseTo(4);
    });

    it.each([0, 0.7, 2, -1.3])('undoes findHullPoint, for a ship at an angle of %d', (angle) => {
        // Its drawing isn't loaded here, so this uses the default distance.
        const ship = { x: 3, y: -2, angle, appearance: 'chevron' as const };
        const direction = 0.4;
        const point = getPointOnShip(ship, findHullPoint(ship, direction, 0.8));

        expect(point.x).toBeCloseTo(3 + Math.cos(direction) * 0.8);
        expect(point.y).toBeCloseTo(-2 + Math.sin(direction) * 0.8);
    });

    it('stays on the same part of the ship as it turns', () => {
        const ship = { x: 0, y: 0, angle: 0, appearance: 'chevron' as const };
        const point = findHullPoint(ship, 0, 0.8);
        const turned = getPointOnShip({ ...ship, angle: Math.PI }, point);

        expect(turned.x).toBeCloseTo(-0.8);
        expect(turned.y).toBeCloseTo(0);
    });
});
