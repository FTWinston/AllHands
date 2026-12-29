import { Position } from 'common-data/features/space/types/Position';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { cellSpacing } from 'common-data/features/space/utils/cells';
import { clampAngle, determineAngle, distance } from 'common-data/features/space/utils/vectors';

/** Every eighth of a turn from straight ahead, in the direction that angles increase, which is anticlockwise. */
const directions = ['ahead', 'ahead left', 'left', 'behind left', 'behind', 'behind right', 'right', 'ahead right'];

/** Says where a hexagon is from a ship, e.g. "3 hexes ahead left". */
export function describeCell(ship: Position, cell: Vector2D) {
    const hexes = Math.round(distance(ship, cell) / cellSpacing);
    if (hexes === 0) {
        return 'Here';
    }

    const eighth = Math.round(clampAngle(determineAngle(ship, cell) - ship.angle) / (Math.PI / 4));
    return `${hexes} ${hexes === 1 ? 'hex' : 'hexes'} ${directions[(eighth + 8) % 8]}`;
}
