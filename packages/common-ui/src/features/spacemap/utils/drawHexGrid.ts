import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { Rectangle } from '../types/Rectangle';

export const horizontalHexSpacing = 1.5;
export const verticalHexSpacing = 1.7320508075688772;

export function getClosestCellCenter(x: number, y: number, cellRadius: number = 1): Vector2D {
    const fCol = x * 2 / 3 / cellRadius;
    const fRow = (x - Math.sqrt(3) * y) / -3 / cellRadius;
    const fThirdCoord = -fCol - fRow;

    let iCol = Math.round(fCol);
    let iRow = Math.round(fRow);
    const iThird = Math.round(fThirdCoord);

    const colDiff = Math.abs(iCol - fCol);
    const rowDiff = Math.abs(iRow - fRow);
    const thirdDiff = Math.abs(iThird - fThirdCoord);

    if (colDiff >= rowDiff) {
        if (colDiff >= thirdDiff) {
            iCol = -iRow - iThird;
        }
    } else if (rowDiff >= colDiff && rowDiff >= thirdDiff) {
        iRow = -iCol - iThird;
    }

    return {
        x: horizontalHexSpacing * iCol * cellRadius,
        y: verticalHexSpacing * (iRow + iCol / 2) * cellRadius,
    };
}

/** Half of a hexagon's outline, as the other half is its neighbors'. Where each point is, relative to the center of a cell with a radius of 1. */
const cellOutline = [0, 1, 2, 3].map(point => ({
    x: Math.cos(Math.PI / 3 * point),
    y: Math.sin(Math.PI / 3 * point),
}));

/** The lines of that, each made up of a number of thinner ones, side by side. */
function getCellLines(strands: number, strandWidth: number) {
    return [0, 1, 2].flatMap(line => Array.from({ length: strands }, (_, strand) => {
        const [start, end] = [cellOutline[line], cellOutline[line + 1]];
        const direction = { x: end.x - start.x, y: end.y - start.y };

        const offset = (strand - (strands - 1) / 2) * strandWidth;
        // Those off to one side end sooner, where they meet the ones beside the next line. Crossing them would leave a bright spot.
        const trim = Math.abs(offset) / Math.sqrt(3);

        return {
            startX: start.x + direction.y * offset + direction.x * trim,
            startY: start.y - direction.x * offset + direction.y * trim,
            endX: end.x + direction.y * offset - direction.x * trim,
            endY: end.y - direction.x * offset - direction.y * trim,
        };
    }));
}

/** The last grid drawn, as building one with hundreds of cells every frame is slow. Moving the view doesn't change it, only the view's size or zoom. */
let grid: { columns: number; rows: number; strands: number; strandWidth: number; path: Path2D } | undefined;

/** Get the outlines of a block of cells with a radius of 1, relative to the center of the first. */
function getGridPath(columns: number, rows: number, strands: number, strandWidth: number) {
    // A strand by itself is in the middle of its line, however wide it is, so zooming doesn't change it.
    if (strands === 1) {
        strandWidth = 0;
    }

    if (grid?.columns !== columns || grid.rows !== rows || grid.strands !== strands || grid.strandWidth !== strandWidth) {
        // The whole grid is a single path, as stroking each cell separately is slower still.
        const path = new Path2D();
        const cellLines = getCellLines(strands, strandWidth);

        for (let column = 0; column < columns; column++) {
            const x = column * horizontalHexSpacing;
            // Every other column is half a cell further up.
            const startY = column % 2 === 0 ? 0 : -verticalHexSpacing / 2;

            for (let row = 0; row < rows; row++) {
                const y = startY + row * verticalHexSpacing;

                for (const { startX, startY, endX, endY } of cellLines) {
                    path.moveTo(x + startX, y + startY);
                    path.lineTo(x + endX, y + endY);
                }
            }
        }

        grid = { columns, rows, strands, strandWidth, path };
    }

    return grid.path;
}

/** Draw a grid of cells with a radius of 1 over the given bounds. Its lines are `pixelSize` thick, which is `pixelRatio` of the canvas's own pixels. */
export function drawHexGrid(ctx: CanvasRenderingContext2D, bounds: Rectangle, pixelSize: number, strokeStyle: string, pixelRatio = 1) {
    // The grid looks the same from any of its cells, so it can always be drawn from the one in the corner.
    const firstCell = getClosestCellCenter(bounds.x - 1, bounds.y - 1);

    // That's up to 2 cell radii outside the bounds, or up to 3 vertically for the columns that are further up. A cell to the right can reach 1 back into them.
    const columns = Math.ceil((bounds.width + 3) / horizontalHexSpacing);
    const rows = Math.ceil((bounds.height + 3) / verticalHexSpacing);

    // Lines any thicker than one of the canvas's pixels are far slower to draw, enough to double the viewscreen's work, so they're drawn as several thin ones instead.
    const strands = Math.ceil(pixelRatio);
    const strandWidth = pixelSize / strands;

    ctx.lineWidth = strandWidth;
    ctx.strokeStyle = strokeStyle;

    ctx.translate(firstCell.x, firstCell.y);
    ctx.stroke(getGridPath(columns, rows, strands, strandWidth));
    ctx.translate(-firstCell.x, -firstCell.y);
}
