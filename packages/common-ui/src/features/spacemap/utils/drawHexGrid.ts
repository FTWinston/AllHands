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

export function drawHexGrid(
    ctx: CanvasRenderingContext2D,
    bounds: Rectangle,
    cellRadius: number,
    lineWidth: number,
    strokeStyle: string
) {
    let currentCell = getClosestCellCenter(
        bounds.x - cellRadius,
        bounds.y - cellRadius,
        cellRadius
    );

    const insetStartY = currentCell.y;
    const outsetStartY = currentCell.y - cellRadius * verticalHexSpacing / 2;

    let outset = true;
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = strokeStyle;

    // The whole grid is a single path, as stroking hundreds of cells separately every frame is slow.
    ctx.beginPath();

    const maxX = bounds.x + bounds.width + cellRadius;
    const maxY = bounds.y + bounds.height + cellRadius;

    while (currentCell.x < maxX) {
        while (currentCell.y < maxY) {
            ctx.moveTo(currentCell.x + cellOutline[0].x * cellRadius, currentCell.y + cellOutline[0].y * cellRadius);
            for (let point = 1; point < cellOutline.length; point++) {
                ctx.lineTo(currentCell.x + cellOutline[point].x * cellRadius, currentCell.y + cellOutline[point].y * cellRadius);
            }

            currentCell.y += verticalHexSpacing * cellRadius;
        }

        currentCell.x += horizontalHexSpacing * cellRadius;
        currentCell.y = outset
            ? outsetStartY
            : insetStartY;

        outset = !outset;
    }

    ctx.stroke();
}
