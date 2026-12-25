/** Null if there's nothing to take the mean of. */
export const mean = (values: readonly number[]) => (values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : null);

/**
 * The range that the true rate of something is 95% likely to be in, having seen it happen this many times out of so many (a Wilson score interval).
 * With only a few to go by it's very wide, which is the point of showing it.
 */
export function getLikelyRange(times: number, outOf: number): [low: number, high: number] {
    const z = 1.96;
    const rate = times / outOf;
    const middle = rate + z * z / (2 * outOf);
    const spread = z * Math.sqrt(rate * (1 - rate) / outOf + z * z / (4 * outOf * outOf));
    const scale = 1 + z * z / outOf;
    return [Math.max(0, (middle - spread) / scale), Math.min(1, (middle + spread) / scale)];
}
