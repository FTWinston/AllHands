import { describe, expect, it } from 'vitest';
import { findCellTowards } from './findCellTowards';

const directions = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

/** A block of hexagons, laid out as they are on the map. */
const cells = Array.from({ length: 9 }, (_, column) => Array.from({ length: 9 }, (_, row) => ({
    x: (column - 4) * 1.5,
    y: (row - 4 + (column % 2) / 2) * Math.sqrt(3),
}))).flat();

const middle = { x: 0, y: 0 };

describe('findCellTowards', () => {
    it('moves to the neighbour in line with the direction', () => {
        const up = findCellTowards(middle, directions.up, cells)!;
        expect(up.x).toBeCloseTo(0);
        expect(up.y).toBeCloseTo(-Math.sqrt(3));
    });

    it('moves to a neighbour to the side, as there is none in line', () => {
        const right = findCellTowards(middle, directions.right, cells)!;
        expect(right.x).toBeCloseTo(1.5);
        expect(Math.abs(right.y)).toBeCloseTo(Math.sqrt(3) / 2);
    });

    it('gives null at the edge, rather than turning back', () => {
        expect(findCellTowards(middle, directions.left, [middle, { x: 5, y: 0 }])).toBeNull();
        expect(findCellTowards(middle, directions.left, [middle])).toBeNull();
    });

    it('can reach every cell from the middle', () => {
        const start = cells.find(cell => cell.x === 0 && Math.abs(cell.y) < 0.01)!;
        const reached = new Set([start]);
        for (const cell of reached) {
            for (const direction of Object.values(directions)) {
                const next = findCellTowards(cell, direction, cells);
                if (next) {
                    reached.add(next);
                }
            }
        }
        expect(reached.size).toBe(cells.length);
    });

    it('jumps over a gap', () => {
        const far = { x: 6, y: 0.5 };
        expect(findCellTowards(middle, directions.right, [middle, far])).toBe(far);
    });
});
