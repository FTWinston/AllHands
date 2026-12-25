import { Vector2D } from 'common-data/features/space/types/Vector2D';

// Hexagon geometry constants (flat-top hex)
// These match the SpaceMap's hex grid exactly
export const horizontalHexSpacing = 1.5;
export const verticalHexSpacing = Math.sqrt(3); // 1.7320508075688772

// Convert axial hex coordinates (col, row) to world position
// This matches getClosestCellCenter in drawHexGrid.ts
export function hexToWorld(col: number, row: number): Vector2D {
    return {
        x: horizontalHexSpacing * col,
        y: verticalHexSpacing * (row + col / 2),
    };
}

// Convert world position to axial hex coordinates (col, row)
// This is the inverse of hexToWorld, matching getClosestCellCenter logic
export function worldToHex(worldX: number, worldY: number): { col: number; row: number } {
    // Using cube coordinates for accurate hex picking
    const fCol = worldX * 2 / 3;
    const fRow = (worldX - Math.sqrt(3) * worldY) / -3;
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

    return { col: iCol, row: iRow };
}

type MapView = {
    /** Where the map is in the window. */
    bounds: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
    /** The world position in the middle of the map. */
    center: Vector2D;
    cellRadius: number;
};

/** The world position of the middle of the cell at a point in the window, or null if that's not on the map. */
export function findCellAt(point: Vector2D, { bounds, center, cellRadius }: MapView): Vector2D | null {
    const x = point.x - bounds.left;
    const y = point.y - bounds.top;
    if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) {
        return null;
    }

    const { col, row } = worldToHex(
        center.x + (x - bounds.width / 2) / cellRadius,
        center.y + (y - bounds.height / 2) / cellRadius
    );
    return hexToWorld(col, row);
}
