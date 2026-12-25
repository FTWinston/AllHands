import fs from 'fs';
import path from 'path';
import { app, type BrowserWindow } from 'electron';
import { ResolutionSetting } from './ResolutionSetting';
import type { Resolution } from 'common-data/types/ResolutionState';

const getFilePath = () => path.join(app.getPath('userData'), 'resolution.json');

function load(): Resolution | null {
    try {
        const saved = JSON.parse(fs.readFileSync(getFilePath(), 'utf-8'));
        return Number.isInteger(saved?.width) && Number.isInteger(saved?.height) ? { width: saved.width, height: saved.height } : null;
    } catch {
        // Nothing has been chosen yet.
        return null;
    }
}

function save(resolution: Resolution | null) {
    try {
        fs.writeFileSync(getFilePath(), JSON.stringify(resolution));
    } catch (error) {
        console.error('Couldn\'t save the resolution, so it will only last until the game closes:', error);
    }
}

/** Lets a window change its display's resolution, telling its page whenever something about that changes. There's nothing here if that isn't possible, as it's only been done for Windows. */
export async function createResolutionSetting(window: BrowserWindow): Promise<ResolutionSetting | null> {
    if (process.platform !== 'win32') {
        return null;
    }

    try {
        // Only loaded here, so that if the library it uses won't load, only this setting is missing.
        const { windowsDisplays } = await import('./windowsDisplays.js');
        const setting = new ResolutionSetting(window, windowsDisplays, load(), save, state => window.webContents.send('resolution-state', state));
        // Checks that it can be used before offering it.
        setting.getState();
        return setting;
    } catch (error) {
        console.error('The resolution can\'t be changed:', error);
        return null;
    }
}
