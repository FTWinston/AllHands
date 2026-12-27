// Runs the game with its screens served live, so that changes to their code show in the running game without building anything.
// Phones join at the address in the lobby, as usual, but it leads to a Vite server that passes everything to do with the game on to the real one.
// The app and its engine are bundled afresh each time, with the dev tools on, so after changing those, stop this and run it again.
import { spawn } from 'child_process';
import { readFileSync } from 'fs';
import path from 'path';
import electron from 'electron';
import { build } from 'esbuild';
import { createLogger, createServer } from 'vite';
import waitOn from 'wait-on';
import { editionAliases } from './edition.mjs';

const packages = path.join(import.meta.dirname, 'packages');
const gameApp = path.join(packages, 'game-app');

const { httpPort } = JSON.parse(readFileSync(path.join(gameApp, 'config', 'server.json'), 'utf-8'));
const playerUiPort = httpPort + 1;
const gameUiPort = httpPort + 2;

// What was last built for `npm run dev`, or for packaging, is left alone.
// This is beside dist, so that both find everything else in the same places.
const liveApp = path.join(gameApp, 'live');

await build({
    absWorkingDir: gameApp,
    entryPoints: ['src/main.ts', 'src/preload.ts', 'src/macDisplayChanger.ts'],
    outdir: liveApp,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    sourcemap: true,
    keepNames: true,
    // With DEMO=true, this has the demo's content, as the Vite servers do.
    alias: editionAliases,
    define: { 'process.env.DEV_TOOLS': '"true"' },
    // The same as in the engine's own build, and what loads a native library.
    external: ['electron', '@colyseus/*', 'express', 'koffi'],
    plugins: [{
        name: 'use-engine-source',
        setup: ({ onResolve }) => onResolve({ filter: /^engine$/ }, () => ({ path: path.join(packages, 'engine', 'src', 'index.ts') })),
    }],
    logLevel: 'warning',
});

// Phones' connections drop whenever they reload, and they keep trying to join while there's no game. Vite would log an error with its stack each time.
const customLogger = createLogger();
const logError = customLogger.error;
customLogger.error = (message, options) => {
    if (!/proxy (socket )?error/.test(message)) {
        logError(message, options);
    }
};

const serveUi = async (name, port, options) => {
    const server = await createServer({
        root: path.join(packages, name),
        clearScreen: false,
        customLogger,
        ...options,
        server: { port, strictPort: true, ...options.server },
    });
    await server.listen();
};

const gameServer = `http://localhost:${httpPort}`;

await Promise.all([
    // Only this computer shows the viewscreen, so this isn't served to anything else.
    serveUi('game-ui', gameUiPort, { mode: 'devtools' }),
    serveUi('player-ui', playerUiPort, {
        server: {
            host: true,
            // The game server decides what can join it, as it does without this in the way.
            cors: false,
            proxy: {
                '/matchmake': gameServer,
                // Each room's web socket.
                '^/[\\w-]+/[\\w-]+\\?.*sessionId=': { target: gameServer, ws: true },
            },
        },
    }),
]);

const app = spawn(electron, [path.join(liveApp, 'main.js')], {
    stdio: 'inherit',
    env: { ...process.env, LIVE_GAME_UI_URL: `http://localhost:${gameUiPort}/`, LIVE_PLAYER_UI_PORT: String(playerUiPort) },
});

let players;

app.on('exit', (code) => {
    // Its browser windows close along with it.
    players?.kill();
    process.exit(code ?? 1);
});

// The game is only served once Start is pressed.
await waitOn({ resources: [`tcp:${httpPort}`] });

players = spawn(process.execPath, [path.join(import.meta.dirname, 'launch-players.ts')], {
    stdio: 'inherit',
    env: { ...process.env, GAME_URL: `http://localhost:${playerUiPort}/` },
});
