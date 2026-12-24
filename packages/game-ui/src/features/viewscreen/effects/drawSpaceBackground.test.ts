import { describe, expect, it } from 'vitest';
import { drawStars } from './drawSpaceBackground';

/** Draw the stars on a canvas of the given size, returning the middle of each rectangle that they're drawn with. */
function getStarPositions(width: number, height: number) {
    const positions: { x: number; y: number }[] = [];
    const ctx = {
        canvas: { width, height },
        fillRect: (x: number, y: number, w: number, h: number) => positions.push({ x: x + w / 2, y: y + h / 2 }),
    } as unknown as CanvasRenderingContext2D;

    drawStars(ctx, { x: 12.3, y: -45.6 }, 32, 0);

    return positions;
}

describe('drawStars', () => {
    it.each([[1920, 1080], [2560, 1440], [3840, 2160], [5120, 1440]])('spreads stars over the whole of a %i by %i screen', (width, height) => {
        const columns = 6;
        const rows = 3;
        const counts = Array.from({ length: columns * rows }, () => 0);

        for (const { x, y } of getStarPositions(width, height)) {
            const column = Math.min(columns - 1, Math.floor(x * columns / width));
            const row = Math.min(rows - 1, Math.floor(y * rows / height));
            counts[row * columns + column]++;
        }

        expect(Math.min(...counts)).toBeGreaterThan(0);
    });
});
