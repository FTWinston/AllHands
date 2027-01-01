import { describe, expect, it } from 'vitest';
import { cellSpacing, describeDistance } from './cells';

describe('describeDistance', () => {
    it('gives a distance to the nearest cell', () => {
        expect(describeDistance(3 * cellSpacing)).toBe('3 cells');
        expect(describeDistance(3.4 * cellSpacing)).toBe('3 cells');
        expect(describeDistance(3.6 * cellSpacing)).toBe('4 cells');
    });

    it('never says that something reaches no distance at all', () => {
        expect(describeDistance(cellSpacing)).toBe('1 cell');
        expect(describeDistance(0.3 * cellSpacing)).toBe('1 cell');
    });
});
