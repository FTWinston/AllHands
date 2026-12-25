import { getLikelyRange } from './statistics';

export const table = (headings: readonly string[], rows: readonly (readonly (string | number)[])[]) => [
    `| ${headings.join(' | ')} |`,
    `|${headings.map(() => '---').join('|')}|`,
    ...rows.map(row => `| ${row.join(' | ')} |`),
].join('\n');

const nothing = '–';

export const formatNumber = (value: number | null, digits = 0) => value?.toFixed(digits) ?? nothing;

export const formatPercent = (part: number, whole: number) => (whole > 0 ? `${Math.round(part / whole * 100)}%` : nothing);

/** The range that the true rate of something is likely to be in, given how often it happened (see `getLikelyRange`). */
export function formatLikelyRange(times: number, outOf: number) {
    if (outOf === 0) {
        return nothing;
    }

    const [low, high] = getLikelyRange(times, outOf);
    return `${Math.round(low * 100)}–${Math.round(high * 100)}%`;
}
