import { describe, expect, it } from 'vitest';
import { describeCell } from './describeCell';

describe('describeCell', () => {
    const ship = { x: 0, y: 0, angle: 0 };

    it('says how many hexagons away a cell is, and which way', () => {
        expect(describeCell(ship, { x: 3 * Math.sqrt(3), y: 0 })).toBe('3 hexes ahead');
        expect(describeCell(ship, { x: -Math.sqrt(3), y: 0 })).toBe('1 hex behind');
    });

    it('has left and right as the crew see them, with y going down the screen', () => {
        expect(describeCell(ship, { x: 0, y: -3.4 })).toBe('2 hexes left');
        expect(describeCell(ship, { x: 0, y: 3.4 })).toBe('2 hexes right');
        expect(describeCell(ship, { x: 1.5, y: -0.866 })).toBe('1 hex ahead left');
        expect(describeCell(ship, { x: -1.5, y: 0.866 })).toBe('1 hex behind right');
    });

    it('is relative to the way the ship faces, however many times it has turned', () => {
        // Angles increase anticlockwise, so this ship faces up the screen.
        for (const turns of [-1, 0, 2]) {
            const facingUp = { x: 5, y: 5, angle: Math.PI / 2 + turns * 2 * Math.PI };
            expect(describeCell(facingUp, { x: 5, y: 5 - 3.4 })).toBe('2 hexes ahead');
            expect(describeCell(facingUp, { x: 5 + 3.4, y: 5 })).toBe('2 hexes right');
        }
    });

    it('says when a cell is the one the ship is in', () => {
        expect(describeCell(ship, { x: 0.3, y: 0.3 })).toBe('Here');
    });
});
