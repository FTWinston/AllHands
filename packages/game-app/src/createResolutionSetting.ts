import fs from 'fs';
import path from 'path';
import { app, type BrowserWindow } from 'electron';
import { ResolutionSetting, type Displays } from './ResolutionSetting';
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

/** This operating system's displays, or null if it's one that this hasn't been done for. They're only loaded here, so that if the library they use won't load, only this setting is missing. */
async function loadDisplays(): Promise<Displays | null> {
    switch (process.platform) {
        case 'win32':
            return (await import('./windowsDisplays.js')).windowsDisplays;
        case 'darwin':
            return (await import('./macDisplays.js')).macDisplays;
        default:
            return null;
    }
}

/** Lets a window change its display's resolution, telling its page whenever something about that changes. There's nothing here if that isn't possible, as it's only been done for Windows and macOS. */
export async function createResolutionSetting(window: BrowserWindow): Promise<ResolutionSetting | null> {
    try {
        const displays = await loadDisplays();
        if (!displays) {
            return null;
        }

        const setting = new ResolutionSetting(window, displays, load(), save, state => window.webContents.send('resolution-state', state));
        // Checks that it can be used before offering it.
        setting.getState();
        return setting;
    } catch (error) {
        console.error('The resolution can\'t be changed:', error);
        return null;
    }
}
