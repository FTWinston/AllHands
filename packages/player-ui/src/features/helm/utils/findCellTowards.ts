import { Vector2D } from 'common-data/features/space/types/Vector2D';

/** How far to either side of a direction still counts as being in it: enough that every neighbouring hexagon is in at least one of the four. */
const maxOffDirection = Math.PI / 3 + 0.01;

/** Finds the nearest of these positions in a direction from another, favouring those most nearly in line with it. */
export function findCellTowards<T extends Vector2D>(from: Vector2D, direction: Vector2D, cells: readonly T[]): T | null {
    let best: T | null = null;
    let bestScore = Infinity;

    for (const cell of cells) {
        const x = cell.x - from.x;
        const y = cell.y - from.y;
        const distance = Math.hypot(x, y);
        if (distance < 0.01) {
            continue;
        }

        const offDirection = Math.acos(Math.max(-1, Math.min(1, (x * direction.x + y * direction.y) / distance)));
        const score = distance * (1 + offDirection);
        if (offDirection <= maxOffDirection && score < bestScore) {
            best = cell;
            bestScore = score;
        }
    }

    return best;
}
