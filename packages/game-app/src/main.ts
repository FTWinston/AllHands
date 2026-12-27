import path from 'path';

import { app, BrowserWindow, ipcMain, app as electronApp } from 'electron';
import { getSavedRunInfo, startServer } from 'engine';

import { createResolutionSetting } from './createResolutionSetting';
import { getClientConfig } from './getClientConfig';
import { getServerConfig } from './getServerConfig';
import { keepFillingDisplay } from './keepFillingDisplay';
import { setMacMenu } from './setMacMenu';

import type { ResolutionSetting } from './ResolutionSetting';
import type { Resolution } from 'common-data/types/ResolutionState';
import type { ServerAddress } from 'common-data/types/ServerAddress';
import type { ServerConfig } from 'common-data/types/ServerConfig';

// Add global error handlers to prevent app from quitting on errors
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    // Don't exit the process
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    // Don't exit the process
});

const clientConfig = getClientConfig();

const isMac = process.platform === 'darwin';

/** How `npm run dev:live` says where it's serving the screens from. A packaged app ignores this, so that it only ever shows its own files. */
const { LIVE_GAME_UI_URL, LIVE_PLAYER_UI_PORT }: typeof process.env = electronApp.isPackaged ? {} : process.env;

/** The server that's running, if there is one. */
let server: undefined | { address: ServerAddress; multiship: boolean; continueRun: boolean; stop: () => Promise<void> };

let lastServerChange: Promise<unknown> = Promise.resolve();

/** Starts or stops the server once any earlier start or stop is done, so that a new server never finds the last one still using its port. */
function changeServer<T>(change: () => Promise<T>): Promise<T> {
    const result = lastServerChange.then(change);
    lastServerChange = result.catch(() => {});
    return result;
}

async function stopServer() {
    const stopping = server;
    server = undefined;
    await stopping?.stop();
}

async function hostServer(configOverride?: Partial<ServerConfig>): Promise<ServerAddress> {
    const serverConfig: ServerConfig = { ...getServerConfig(), ...configOverride };
    const { multiship, continueRun = false } = serverConfig;

    // The window forgets that it was hosting if it's reloaded, so give it back the server that's still running, along with its game.
    // Not if it's now asked for a new game rather than a saved one, or the other way around, as that server would go on making the kind it was started for.
    if (server?.multiship === multiship && server.continueRun === continueRun) {
        return server.address;
    }

    await stopServer();

    const address = { ip: serverConfig.ipAddress, port: LIVE_PLAYER_UI_PORT ? Number(LIVE_PLAYER_UI_PORT) : serverConfig.httpPort };
    server = { address, multiship, continueRun, stop: await startServer(serverConfig) };
    return address;
}

/** What changes the main window's display, if that's possible. */
let resolutionSetting: Promise<ResolutionSetting | null> = Promise.resolve(null);

function createWindow() {
    const mainWindow = new BrowserWindow({
        width: clientConfig.width,
        height: clientConfig.height,
        fullscreen: clientConfig.fullscreen,
        autoHideMenuBar: true,
        // This has to stay resizable, even in fullscreen mode: on Windows, Electron 45 leaves a window that isn't at its usual size, covering only part of the screen.
        // Frame off in fullscreen mode, on otherwise. macOS hides it in fullscreen by itself, and it's needed there for when the player leaves that.
        frame: isMac || !clientConfig.fullscreen,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
        },
    });

    resolutionSetting = createResolutionSetting(mainWindow);
    // macOS fits a fullscreen window to its display by itself, leaving out any part beside the camera, so shouldn't be told to cover all of it.
    keepFillingDisplay(mainWindow, async () => (await resolutionSetting)?.windowSettled(), { fitsByItself: isMac });

    if (LIVE_GAME_UI_URL) {
        mainWindow.loadURL(LIVE_GAME_UI_URL);
        return;
    }

    const hostUiIndexPath = electronApp.isPackaged
        ? path.join(process.resourcesPath, 'app', 'game-ui', 'index.html')
        : path.join(__dirname, '..', '..', 'game-ui', 'dist', 'index.html');

    mainWindow.loadFile(hostUiIndexPath);
}

async function quitApp() {
    await changeServer(stopServer);

    app.quit();
}

app.on('window-all-closed', quitApp);

if (isMac) {
    // Quitting from the menu, with Cmd+Q or from the Dock doesn't emit `window-all-closed`, so stop the server before letting that go ahead.
    app.on('before-quit', (event) => {
        if (server) {
            event.preventDefault();
            quitApp();
        }
    });
}

app.whenReady().then(() => {
    ipcMain.handle('get-client-config', () => clientConfig);

    ipcMain.handle('start-server', (_event, configOverride?: Partial<ServerConfig>) => changeServer(() => hostServer(configOverride)));

    ipcMain.handle('stop-server', () => changeServer(stopServer));

    ipcMain.handle('get-saved-run', () => {
        const { savedRunFile } = getServerConfig();
        return savedRunFile ? getSavedRunInfo(savedRunFile) : null;
    });

    ipcMain.handle('quit', quitApp);

    ipcMain.handle('get-resolution-state', async () => (await resolutionSetting)?.getState() ?? null);

    ipcMain.handle('try-resolution', async (_event, resolution: Resolution) => (await resolutionSetting)?.try(resolution) ?? false);

    ipcMain.handle('keep-resolution', async () => (await resolutionSetting)?.keep());

    ipcMain.handle('undo-resolution', async () => (await resolutionSetting)?.undo());

    if (isMac) {
        setMacMenu();
    }

    createWindow();

    app.on('activate', function () {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});
