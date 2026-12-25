import { describe, expect, it } from 'vitest';
import { StagedLines } from './StagedLines';

const shields = () => new StagedLines([[0.75, 'Holding.'], [0.5, 'Half.'], [0.25, 'Nearly gone.']], 'falling');

describe('StagedLines', () => {
    it('gives each line once, as its stage is reached', () => {
        const lines = shields();

        expect(lines.next(0.8)).toBeNull();
        expect(lines.next(0.75)).toBe('Holding.');
        expect(lines.next(0.6)).toBeNull();
        expect(lines.next(0.4)).toBe('Half.');
        expect(lines.next(0.1)).toBe('Nearly gone.');
        expect(lines.next(0)).toBeNull();
    });

    it('gives only the last of several stages reached at once, and never the ones it skipped', () => {
        const lines = shields();

        expect(lines.next(0.3)).toBe('Half.');
        expect(lines.next(0.7)).toBeNull();
        expect(lines.next(0.2)).toBe('Nearly gone.');
    });

    it('can follow something that rises instead', () => {
        const lines = new StagedLines([[1 / 3, 'A third.'], [2 / 3, 'Two thirds.']], 'rising');

        expect(lines.next(0.3)).toBeNull();
        expect(lines.next(0.4)).toBe('A third.');
        expect(lines.next(0.9)).toBe('Two thirds.');
        expect(lines.next(1)).toBeNull();
    });

    it('starts again when it is reset', () => {
        const lines = shields();
        lines.next(0.1);

        lines.reset();

        expect(lines.next(1)).toBeNull();
        expect(lines.next(0.7)).toBe('Holding.');
    });
});
