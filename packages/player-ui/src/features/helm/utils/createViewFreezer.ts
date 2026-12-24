import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { distance } from 'common-data/features/space/utils/vectors';

/** How long it takes to catch up once it's no longer frozen, in milliseconds. */
const catchUpDuration = 2000;

/**
 * Makes a function that returns the position it's given, except that while `isFrozen` is true, it sticks to the one it was given when that began.
 * If it's left more than `maxDrift` behind, it catches up in one go, and stays frozen there.
 * Once `isFrozen` is false again, it moves smoothly from there to wherever the position now is.
 * It has to be called for every frame that's drawn, as it only notices these changes when it is.
 */
export function createViewFreezer() {
    let frozenPosition: Vector2D | null = null;
    let catchUp: { from: Vector2D; startTime: number } | null = null;

    return (isFrozen: boolean, position: Vector2D, maxDrift = Infinity): Vector2D => {
        if (isFrozen) {
            catchUp = null;
            if (!frozenPosition || distance(frozenPosition, position) > maxDrift) {
                frozenPosition = position;
            }
            return frozenPosition;
        }

        if (frozenPosition) {
            catchUp = { from: frozenPosition, startTime: performance.now() };
            frozenPosition = null;
        }

        if (!catchUp) {
            return position;
        }

        const progress = (performance.now() - catchUp.startTime) / catchUpDuration;
        if (progress >= 1) {
            catchUp = null;
            return position;
        }

        // Slows down as it gets there.
        const eased = 1 - Math.pow(1 - progress, 3);
        return {
            x: catchUp.from.x + (position.x - catchUp.from.x) * eased,
            y: catchUp.from.y + (position.y - catchUp.from.y) * eased,
        };
    };
}
