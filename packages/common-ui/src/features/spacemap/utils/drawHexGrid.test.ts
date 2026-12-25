import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawHexGrid } from './drawHexGrid';
import type { Rectangle } from '../types/Rectangle';

type Line = { x1: number; y1: number; x2: number; y2: number };

let pathsCreated = 0;

class FakePath {
    readonly lines: Line[] = [];
    private x = 0;
    private y = 0;

    constructor() {
        pathsCreated++;
    }

    moveTo(x: number, y: number) {
        this.x = x;
        this.y = y;
    }

    lineTo(x: number, y: number) {
        this.lines.push({ x1: this.x, y1: this.y, x2: x, y2: y });
        this.moveTo(x, y);
    }
}

const getKey = ({ x1, y1, x2, y2 }: Line) => [x1, y1, x2, y2].map(value => Math.round(value * 1000)).join();

/** Draw the grid, returning a key for each line in it. */
function drawGrid(bounds: Rectangle) {
    const offset = { x: 0, y: 0 };
    const keys = new Set<string>();
    const ctx = {
        translate(x: number, y: number) {
            offset.x += x;
            offset.y += y;
        },
        stroke(path: FakePath) {
            for (const { x1, y1, x2, y2 } of path.lines) {
                keys.add(getKey({ x1: x1 + offset.x, y1: y1 + offset.y, x2: x2 + offset.x, y2: y2 + offset.y }));
            }
        },
    } as unknown as CanvasRenderingContext2D;

    drawHexGrid(ctx, bounds, 0.03, 'green');

    expect(offset.x).toBeCloseTo(0);
    expect(offset.y).toBeCloseTo(0);

    return keys;
}

/** Every line of the grid that's at least partly within the given bounds, worked out from where each cell should be. */
function getExpectedLines(bounds: Rectangle) {
    const lines: Line[] = [];

    for (let column = Math.floor(bounds.x / 1.5) - 2; column * 1.5 < bounds.x + bounds.width + 3; column++) {
        const firstRow = Math.floor(bounds.y / Math.sqrt(3) - column / 2) - 2;

        for (let row = firstRow; row < firstRow + bounds.height / Math.sqrt(3) + 5; row++) {
            const x = column * 1.5;
            const y = (row + column / 2) * Math.sqrt(3);
            const bottom = y + Math.sqrt(3) / 2;

            lines.push(
                { x1: x + 1, y1: y, x2: x + 0.5, y2: bottom },
                { x1: x + 0.5, y1: bottom, x2: x - 0.5, y2: bottom },
                { x1: x - 0.5, y1: bottom, x2: x - 1, y2: y }
            );
        }
    }

    return lines.filter(({ x1, y1, x2, y2 }) => Math.max(x1, x2) > bounds.x && Math.min(x1, x2) < bounds.x + bounds.width
        && Math.max(y1, y2) > bounds.y && Math.min(y1, y2) < bounds.y + bounds.height);
}

describe('drawHexGrid', () => {
    beforeEach(() => {
        pathsCreated = 0;
        vi.stubGlobal('Path2D', FakePath);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it.each([
        { width: 60, height: 33.75 },
        { width: 12.9, height: 25.3 },
        { width: 39.3, height: 77.2 },
        { width: 1, height: 1 },
    ])('covers a view that is $width by $height, wherever it is', ({ width, height }) => {
        for (let step = 0; step < 50; step++) {
            const bounds = { x: step * 0.37 - 9, y: 1000 - step * 0.29, width, height };
            const drawn = drawGrid(bounds);

            expect(getExpectedLines(bounds).filter(line => !drawn.has(getKey(line)))).toEqual([]);
        }
    });

    it.each([1, 1.25, 4 / 3, 2, 2.5])('never draws lines thicker than one of the canvas\'s pixels, at a pixel ratio of %d', (pixelRatio) => {
        const pixelSize = 0.03;
        let path = new FakePath();
        const ctx = { lineWidth: 0, translate() {}, stroke: (stroked: FakePath) => {
            path = stroked;
        } };

        drawHexGrid(ctx as unknown as CanvasRenderingContext2D, { x: 0, y: 0, width: 20, height: 30 }, pixelSize, 'green', pixelRatio);
        expect(ctx.lineWidth / pixelSize * pixelRatio).toBeLessThanOrEqual(1);

        // Side by side, those standing for one line are as thick as it, and centered on it. A cell's first line faces 30 degrees below its right, relative to its center.
        const count = Math.round(pixelSize / ctx.lineWidth);
        const offsets = path.lines.slice(0, count).map(({ x1, y1 }) => x1 * Math.cos(Math.PI / 6) + y1 * Math.sin(Math.PI / 6) - Math.sqrt(3) / 2);

        expect(count * ctx.lineWidth).toBeCloseTo(pixelSize);
        offsets.forEach((offset, index) => expect(offset).toBeCloseTo((index + 0.5) * ctx.lineWidth - pixelSize / 2, 5));
    });

    it('is only built again when the size of the view changes', () => {
        for (let step = 0; step < 50; step++) {
            drawGrid({ x: step * 0.37, y: step * -0.29, width: 20, height: 30 });
        }
        expect(pathsCreated).toBe(1);

        drawGrid({ x: 0, y: 0, width: 25, height: 30 });
        expect(pathsCreated).toBe(2);

        drawGrid({ x: 0, y: 0, width: 25, height: 37.5 });
        expect(pathsCreated).toBe(3);
    });
});
