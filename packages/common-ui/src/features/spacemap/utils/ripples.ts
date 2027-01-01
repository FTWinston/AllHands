import { Vector2D } from 'common-data/features/space/types/Vector2D';

/** How long a ripple takes to reach its target, in game-time milliseconds. It's quick, as the shot's damage is done the moment it's fired. */
export const rippleFlightTime = 300;

/** When each of a shot's ripples sets off, in milliseconds after the first. */
export const rippleTimes = [0, 130, 260, 390] as const;

/** When the last ripple sets off, in milliseconds after the first. */
export const lastRippleTime = Math.max(...rippleTimes);

/** How far ripples that miss go before they've faded away, as a multiple of how far away their target is. */
export const missedRippleReach = 2;

/** How long a shot's ripples last, in game-time milliseconds, including any that miss. */
export const ripplesDuration = lastRippleTime + rippleFlightTime * missedRippleReach;

/** How wide a ripple is as it sets off, and by the time it reaches its target, either side of the middle, in world units. That's about as wide as a ship, so that it doesn't look like it hits others nearby. */
const startHalfWidth = 0.25;
const endHalfWidth = 1.1;

/** How far the middle of a ripple is ahead of its ends, for its half width. */
const curve = 0.45;

/** How far each ripple that's in flight has got, so long after a shot was fired, where 0 is where it was fired from, and 1 is its target. It's only more than that for one that missed. */
export function getRipplesInFlight(elapsed: number, missed: boolean): number[] {
    return rippleTimes
        .map(rippleTime => (elapsed - rippleTime) / rippleFlightTime)
        .filter(progress => progress >= 0 && progress < (missed ? missedRippleReach : 1));
}

/** Add a ripple to the context's path: an arc across the line from where it was fired, bulging the way it's going, which widens as it goes. `reach` is how far away its target is. */
export function traceRipple(ctx: CanvasRenderingContext2D, from: Vector2D, dx: number, dy: number, reach: number, progress: number) {
    const halfWidth = startHalfWidth + (endHalfWidth - startHalfWidth) * Math.min(1, progress);
    const front = reach * progress;
    const back = front - halfWidth * curve;
    // The curve only gets halfway to its control point.
    const control = front + halfWidth * curve;

    ctx.moveTo(from.x + dx * back - dy * halfWidth, from.y + dy * back + dx * halfWidth);
    ctx.quadraticCurveTo(
        from.x + dx * control,
        from.y + dy * control,
        from.x + dx * back + dy * halfWidth,
        from.y + dy * back - dx * halfWidth
    );
}
