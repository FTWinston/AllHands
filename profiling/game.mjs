// Plays the built game by itself, for profile.mjs and smoke.mjs: runs its server without Electron, and a viewscreen and four phones in a headless browser.
import { fork } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

export const here = path.dirname(fileURLToPath(import.meta.url));

/** The phones, each named after the station it plays. */
const roles = ['helm', 'tactical', 'science', 'engineer'];

export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Waits for something to become true. As long as Playwright waits for things by default, which is far longer than any of them should take. */
export async function until(isTrue, getProblem) {
    for (const start = performance.now(); !await isTrue();) {
        if (performance.now() - start > 30_000) {
            throw new Error(getProblem());
        }
        await wait(100);
    }
}

/** Reads options given as `--name=value`, or `--name` for those that are on or off. */
export const getOptions = () => Object.fromEntries(process.argv.slice(2).map((argument) => {
    const [name, value = 'true'] = argument.replace(/^--/, '').split('=');
    return [name, value];
}));

/**
 * Starts the server of a build in profiling/dist, on the given port, with the viewscreen's page on the one after it.
 * If it logs an error, or exits before it's stopped, `onError` is told.
 */
export function startServer(port, build, { execArgv, onError } = {}) {
    const server = fork(path.join(here, 'server.cjs'), [String(port), build], { execArgv, silent: true });
    let log = '';
    for (const stream of [server.stdout, server.stderr]) {
        stream.setEncoding('utf8').on('data', data => log += data);
    }

    let nextId = 0;
    const pending = new Map();
    let exited = null;
    const ready = new Promise((resolve, reject) => {
        // Once it has closed, rather than exited, as there can be more of its log to come until then.
        server.on('close', (code, signal) => {
            exited = new Error(`Server exited (${code ?? signal}): ${log.slice(-2000)}`);
            reject(exited);
            // Nothing asked of it will be answered now.
            for (const request of pending.values()) {
                request.reject(exited);
            }
            pending.clear();
            onError?.(exited.message);
        });
        server.on('message', (message) => {
            if (message.ready) {
                resolve();
            } else if (message.loggedError) {
                onError?.(`Server logged an error: ${message.loggedError}`);
            } else if (pending.has(message.id)) { // Colyseus sends a message of its own.
                const request = pending.get(message.id);
                pending.delete(message.id);
                if (message.error) {
                    request.reject(new Error(message.error));
                } else {
                    request.resolve(message.result);
                }
            }
        });
    });

    return {
        ready,
        getLog: () => log,
        /** Has the server carry out one of the commands in server.cjs. */
        ask: (command, argument) => new Promise((resolve, reject) => {
            if (exited) {
                reject(exited);
                return;
            }
            const id = nextId++;
            pending.set(id, { resolve, reject });
            server.send({ id, command, argument }, error => error && reject(error));
        }),
        stop() {
            server.removeAllListeners('close');
            server.kill();
        },
    };
}

/** A client's page. `prepare` is given it before anything is loaded, to add to it or listen to it. */
async function openClient(browser, name, url, contextOptions, prepare) {
    const context = await browser.newContext(contextOptions);
    const client = { name, page: await context.newPage() };
    await client.page.addInitScript(() => {
        HTMLElement.prototype.requestFullscreen = () => Promise.resolve();
        document.exitFullscreen = () => Promise.resolve();
    });
    await prepare(client);
    await client.page.goto(url);
    return client;
}

/** Has the viewscreen host a game, or if it was reloaded, go back to the one it was hosting. */
export const hostGame = ({ page }) => page.getByText('Start single-crew game').click();

/** Opens the viewscreen, and has it host a game. That has to come before any phones, which can't join until there's a game. */
export async function openViewscreen(browser, port, server, contextOptions, prepare) {
    const viewscreen = await openClient(browser, 'viewscreen', `http://127.0.0.1:${port + 1}/`, contextOptions, async (client) => {
        await client.page.addInitScript((serverPort) => {
            window.electronAPI = {
                getClientConfig: async () => ({}),
                startServer: async () => ({ ip: '127.0.0.1', port: serverPort }),
                stopServer: async () => {},
                quit: () => {},
            };
        }, port);
        await prepare(client);
    });
    await hostGame(viewscreen);
    await until(() => server.getLog().includes('ship joined'), () => 'The viewscreen never joined the game');
    return viewscreen;
}

export const openPhones = (browser, port, contextOptions, prepare) => Promise.all(
    roles.map(role => openClient(browser, role, `http://127.0.0.1:${port}/`, { viewport: { width: 412, height: 915 }, ...contextOptions }, prepare))
);

/** Has each phone play its card in the lobby. The game starts by itself once every role is claimed, after a countdown. */
export async function claimRoles(phones) {
    for (const [index, { name, page }] of phones.entries()) {
        const cards = page.locator('[data-card-hand] [data-card]');
        await cards.nth(3).waitFor().catch(() => {
            throw new Error(`${name}'s phone never showed the four cards to choose a station with`);
        });
        const box = await cards.nth(index).boundingBox();
        const x = box.x + box.width * 0.25;
        await page.mouse.move(x, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(x, 100, { steps: 10 });
        await page.mouse.up();
    }
}

/** Moves the game on to an encounter, once it has started. */
export const startEncounter = (server, encounter) => until(() => server.ask('load', encounter), () => `Couldn't start encounter ${encounter}`);

/** Drags a random card out of the player's hand, onto a random one of the places that will take it. */
export async function playCard({ page }) {
    const cards = page.locator('[data-card-hand] [data-card]');
    const count = await cards.count();
    const box = count > 0 ? await cards.nth(Math.floor(Math.random() * count)).boundingBox({ timeout: 1000 }).catch(() => null) : null;
    if (!box) {
        return;
    }
    const x = box.x + box.width * 0.25;
    await page.mouse.move(x, Math.min(box.y + box.height / 3, 840));
    await page.mouse.down();
    await page.mouse.move(x, box.y - 80, { steps: 4 });
    await wait(100);
    const targets = await page.evaluate(() => [...document.querySelectorAll('[class*="couldDrop"], [class*="_dropping"]')]
        .map(element => element.getBoundingClientRect())
        .filter(({ left, top, width, height }) => left + width / 2 > 0 && left + width / 2 < innerWidth && top + height / 2 > 0 && top + height / 2 < innerHeight)
        .map(({ left, top, width, height }) => [left + width / 2, top + height / 2]));
    const [targetX, targetY] = targets[Math.floor(Math.random() * targets.length)] ?? [x, 300];
    await page.mouse.move(targetX, targetY, { steps: 6 });
    await wait(50);
    await page.mouse.up();
}
