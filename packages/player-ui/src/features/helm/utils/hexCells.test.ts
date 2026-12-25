import { serializeVector } from 'common-data/features/space/utils/vectors';
import { describe, expect, it } from 'vitest';
import { findCellAt, hexToWorld } from './hexCells';

describe('findCellAt', () => {
    /** 400 by 600, with the world's origin in the middle of it, at 220, 350 in the window. */
    const view = { bounds: { left: 20, top: 50, width: 400, height: 600 }, center: { x: 0, y: 0 }, cellRadius: 32 };

    const find = (x: number, y: number, changes: Partial<typeof view> = {}) => {
        const cell = findCellAt({ x, y }, { ...view, ...changes });
        return cell && serializeVector(cell);
    };

    it('finds the cell whose middle is at a point', () => {
        expect(find(220, 350)).toBe('0.000,0.000');
        expect(find(220 + 1.5 * 32, 350 - Math.sqrt(3) / 2 * 32)).toBe('1.500,-0.866');
        expect(find(220 - 3 * 32, 350 + 2 * Math.sqrt(3) * 32)).toBe('-3.000,3.464');
    });

    it('goes by the shape of the cells, right into their corners, rather than the boxes they\'re in', () => {
        // The point on the right of the middle cell, with the cells above and below it either side.
        expect(find(220 + 31, 350)).toBe('0.000,0.000');
        expect(find(220 + 31, 350 - 5)).toBe('1.500,-0.866');
        expect(find(220 + 31, 350 + 5)).toBe('1.500,0.866');

        // Its top edge, and the corner at the right hand end of that.
        const halfHeight = Math.sqrt(3) / 2 * 32;
        expect(find(220, 350 - halfHeight + 1)).toBe('0.000,0.000');
        expect(find(220, 350 - halfHeight - 1)).toBe('0.000,-1.732');
        expect(find(220 + 15, 350 - halfHeight + 1)).toBe('0.000,0.000');
        expect(find(220 + 15, 350 - halfHeight - 1)).toBe('0.000,-1.732');
        expect(find(220 + 18, 350 - halfHeight)).toBe('1.500,-0.866');
    });

    it('allows for where the map is centered, and how far it\'s zoomed out', () => {
        expect(find(220, 350, { center: { x: 10.4, y: -5.3 } })).toBe('10.500,-6.062');
        expect(find(220 + 48, 350, { cellRadius: 16 })).toBe('3.000,0.000');
        expect(find(220 + 48, 350, { cellRadius: 16, center: { x: 3, y: 0 } })).toBe('6.000,0.000');
    });

    it('finds nothing off the map', () => {
        expect(find(21, 51)).not.toBeNull();
        expect(find(19, 350)).toBeNull();
        expect(find(421, 350)).toBeNull();
        expect(find(220, 49)).toBeNull();
        expect(find(220, 651)).toBeNull();
    });

    it('gives cells exactly the position they\'re drawn at', () => {
        for (let col = -4; col <= 4; col++) {
            for (let row = -2; row <= 2; row++) {
                const { x, y } = hexToWorld(col, row);
                expect(find(220 + x * 32, 350 + y * 32)).toBe(serializeVector({ x, y }));
            }
        }
    });
});
