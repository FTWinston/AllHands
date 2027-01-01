/** How far apart the middles of neighbouring cells of the map's hexagonal grid are. Everything else measures distance in units, and a cell's sides are 1 unit long. */
export const cellSpacing = Math.sqrt(3);

/** A distance as players are told it: in cells of the map's grid, to the nearest whole one, though never none. */
export function toCells(distance: number) {
    return Math.max(1, Math.round(distance / cellSpacing));
}

/** A distance as players are told it, e.g. "3 cells". */
export function describeDistance(distance: number) {
    const cells = toCells(distance);
    return `${cells} ${cells === 1 ? 'cell' : 'cells'}`;
}
