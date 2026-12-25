import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The time now, as part of a file name. */
export function getTimestamp() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', '_').replaceAll(':', '');
}

/** Writes a report to read, and the figures behind it, into the given folder. */
export function writeReport(directory: string, markdown: string, data: unknown) {
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'report.md'), markdown);
    writeFileSync(join(directory, 'report.json'), JSON.stringify(data, null, 1));
}
