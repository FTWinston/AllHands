import fs from 'fs';
import path from 'path';
import type { RunEvent, RunLogTimes } from './runEvents';

export type RunLogEntry = RunEvent & RunLogTimes;

/** Where a run's events are written. */
export interface RunLog {
    write(entry: RunLogEntry): void;
    /** Anything written after this is dropped. */
    close(): void;
}

/** A log kept only for as long as the game runs, for tests. */
export function createMemoryRunLog(): RunLog & { entries: RunLogEntry[] } {
    return {
        entries: [],
        write(entry) {
            // As a file would have it, so that nothing in it can change later.
            this.entries.push(JSON.parse(JSON.stringify(entry)) as RunLogEntry);
        },
        close() {},
    };
}

/**
 * A log in a file of its own in the given folder, with one JSON object per line.
 * Each is in the file by the time `write` returns, rather than being queued, so however suddenly the game stops, everything up to then has been kept.
 * That takes a small part of a millisecond, and there are only a few a second.
 * If it can't be written, that's reported once, and the game carries on without it.
 */
export function createFileRunLog(directory: string, runId: string): RunLog {
    const time = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
    const filePath = path.join(directory, `${time}_${runId}.jsonl`);
    let file: number | null = null;

    /** Does something with the file, giving up on it if that fails. */
    const attempt = (action: () => void) => {
        try {
            action();
        } catch (error) {
            file = null;
            console.error(`[run log] Could not write ${filePath}, so the rest of this run isn't being logged:`, error);
        }
    };

    attempt(() => {
        fs.mkdirSync(directory, { recursive: true });
        file = fs.openSync(filePath, 'a');
        console.log(`[run log] Logging this run to ${filePath}`);
    });

    return {
        write(entry) {
            const openFile = file;
            if (openFile !== null) {
                attempt(() => fs.writeSync(openFile, `${JSON.stringify(entry)}\n`));
            }
        },
        close() {
            const openFile = file;
            file = null;
            if (openFile !== null) {
                attempt(() => fs.closeSync(openFile));
            }
        },
    };
}
