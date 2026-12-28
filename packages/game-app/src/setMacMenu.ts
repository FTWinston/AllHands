import { app, Menu } from 'electron';

/**
 * What the app is called on its menu. Electron would otherwise use the name in package.json, and changing the full game's would lose track of where settings are saved.
 * The demo's is already what players should see (see electron-builder.demo.mjs).
 */
const appName = app.getName() === 'All Hands Demo' ? app.getName() : 'All Hands';

/** Puts only what players need in the menu bar, as Electron's own menu can reload or zoom the game. macOS always shows a menu, and Cmd+Q and the like only work if they're on it. */
export function setMacMenu() {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
        {
            label: appName,
            submenu: [
                { role: 'about', label: `About ${appName}` },
                { type: 'separator' },
                { role: 'hide', label: `Hide ${appName}` },
                { role: 'hideOthers' },
                { role: 'unhide' },
                { type: 'separator' },
                { role: 'quit', label: `Quit ${appName}` },
            ],
        },
        {
            label: 'View',
            submenu: [{ role: 'togglefullscreen' }],
        },
        { role: 'windowMenu' },
    ]));
}
