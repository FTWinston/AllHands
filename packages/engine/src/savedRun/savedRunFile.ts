import fs from 'fs';
import path from 'path';
import { parseSavedRun, SavedRunError } from './parseSavedRun';
import type { SavedRun } from './SavedRun';
import type { SavedRunInfo } from 'common-data/types/SavedRunInfo';

/** Reads the run saved in a file, or null if there isn't one. Throws an error if there is, but it can't be continued. */
export function readSavedRun(file: string): SavedRun | null {
    return fs.existsSync(file) ? parseSavedRun(fs.readFileSync(file, 'utf-8')) : null;
}

/** What the main menu says of the run saved in a file, or null if there isn't one. */
export function getSavedRunInfo(file: string): SavedRunInfo | null {
    try {
        const run = readSavedRun(file);
        return run && { sectorNumber: run.progress.sectorNumber };
    } catch (error) {
        console.warn(`[saved run] Can't continue the run in ${file}:`, error instanceof Error ? error.message : error);
        return { problem: error instanceof SavedRunError ? error.problem : 'damaged' };
    }
}

/** Replaces whatever run is in the file. That happens all at once, so if the game is killed partway through, the old one is still there. */
export function writeSavedRun(file: string, run: SavedRun) {
    const unfinished = `${file}.tmp`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(unfinished, JSON.stringify(run));
    fs.renameSync(unfinished, file);
}

export function deleteSavedRun(file: string) {
    fs.rmSync(file, { force: true });
}
