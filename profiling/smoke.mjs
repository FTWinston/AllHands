// Plays a short game with what's been built, as it would be shipped, and fails if anything goes wrong with the server or any of the screens.
// It then loses, starts again, quits partway through a fight, and continues that from the main menu.
// It only checks that everything runs, never how well, how fast, or what the cards did, so that it never fails for no reason.
// Build first, with `node profiling/build.mjs --shipped`, or have `npm run test:smoke` do both. Then:
//   node profiling/smoke.mjs [--encounter=quarantineGate] [--seconds=8] [--port=<any that's free>]
// With --packaged, it plays the app that `npm run package` made for this computer, or another whose path is given, instead of a server and viewscreen that need no Electron.
// That one uses the real game's port, so it can't run while the game does, and leaves what the app looked like in profiling/dist/packaged-screenshots.
// With --demo, as well as either of those, it plays the demo, from `node profiling/build.mjs --demo` or `npm run package:demo`.
// If it fails, what each screen looked like, and what they and the server logged, are left in profiling/dist/smoke-failure.
import { execFile } from 'child_process';
import fs from 'fs';
import { SourceMap } from 'module';
import { createServer } from 'net';
import os from 'os';
import path from 'path';
import { promisify, stripVTControlCharacters } from 'util';
import { chromium } from 'playwright';
import { claimRoles, getOptions, here, hostGame, joinsGame, openPhones, openViewscreen, playCard, startEncounter, startPackagedApp, startServer, until, wait } from './game.mjs';

const root = path.resolve(here, '..');
const gameApp = path.join(root, 'packages', 'game-app');
const isMac = process.platform === 'darwin';

const options = getOptions();
const demo = options.demo === 'true';
/** What it's called, and the folder in profiling/dist that it was built into. */
const [appName, build] = demo ? ['All Hands Demo', 'demo'] : ['All Hands', 'shipped'];
/** The packaged app to play, if it's not to be the server and viewscreen that need no Electron. */
const packagedApp = options.packaged === 'true'
    ? path.join(gameApp, 'release', ...demo ? ['demo'] : [], ...isMac ? ['mac-arm64', `${appName}.app`, 'Contents', 'MacOS', appName] : ['win-unpacked', `${appName}.exe`])
    : options.packaged;
const port = packagedApp
    ? JSON.parse(fs.readFileSync(path.join(gameApp, 'config', 'server.json'), 'utf8')).httpPort
    : Number(options.port ?? await getFreePort());
// This one takes far longer than this to finish, whatever anyone plays, so the crew will still be in it when they rejoin.
const encounter = options.encounter ?? 'quarantineGate';
const seconds = Number(options.seconds ?? 8);
/** No step should take more than a few seconds, even on a slow computer. */
const stepLimit = 60_000;

const failureFolder = path.join(here, 'dist', 'smoke-failure');
const screenshotFolder = path.join(here, 'dist', 'packaged-screenshots');

/** Where one of the UIs was built. The demo's have no source maps, so its errors aren't pointed at our source. */
const getUiFolder = name => packagedApp && !demo ? path.join(root, 'packages', name, 'dist') : path.join(here, 'dist', build, 'app', name);

/** A port that nothing is using, and nor is the one after it, so that this can run in two worktrees at once. */
async function getFreePort() {
    const isFree = candidate => new Promise((resolve) => {
        const probe = createServer();
        probe.on('error', () => resolve(false));
        probe.listen(candidate, () => probe.close(() => resolve(true)));
    });

    for (;;) {
        // Above the port that the real game uses, and below those that the operating system hands out.
        const candidate = 24_000 + Math.floor(Math.random() * 8000);
        if (await isFree(candidate) && await isFree(candidate + 1)) {
            return candidate;
        }
    }
}

const sourceMaps = new Map();

/** Points an error from one of the pages at our source, rather than at what it was built into, and leaves out the parts of its stack that aren't ours. */
function toSource(text) {
    // The packaged app's viewscreen is a file, rather than being served.
    return text.replace(/(?:http:\/\/127\.0\.0\.1:(\d+)|file:\/\/[^\s()?]+\/app\/game-ui)\/([^\s()?]+\.js):(\d+):(\d+)/g, (location, from, file, line, column) => {
        const mapPath = path.join(getUiFolder(Number(from) === port ? 'player-ui' : 'game-ui'), `${file}.map`);
        if (!sourceMaps.has(mapPath)) {
            sourceMaps.set(mapPath, fs.existsSync(mapPath) ? new SourceMap(JSON.parse(fs.readFileSync(mapPath, 'utf8'))) : null);
        }
        const { originalSource, originalLine, originalColumn } = sourceMaps.get(mapPath)?.findEntry(line - 1, column - 1) ?? {};
        return originalSource
            ? `${path.relative(root, path.resolve(path.dirname(mapPath), originalSource)).replaceAll('\\', '/')}:${originalLine + 1}:${originalColumn + 1}`
            : location;
    }).split('\n').filter(line => !/^\s+at .*node_modules\//.test(line)).join('\n');
}

/** What has gone wrong, and how many times, as the same thing often goes wrong again and again. */
const problems = new Map();
let stop;
const stopped = new Promise((_, reject) => stop = reject);
stopped.catch(() => {});

function addProblem(problem) {
    problems.set(problem, (problems.get(problem) ?? 0) + 1);
    // There's no point in waiting for whatever this has broken.
    stop(new Error('Something went wrong'));
}

const describe = ({ name }) => name === 'viewscreen' ? 'The viewscreen' : `${name[0].toUpperCase()}${name.slice(1)}'s phone`;

/** Listens for anything going wrong on a client's page. */
async function listen(client) {
    const { page } = client;
    const where = describe(client);
    clients.push(client);
    client.log = [];
    page.on('pageerror', (error) => {
        const text = toSource(error.stack || String(error));
        client.log.push(`[uncaught] ${text}`);
        addProblem(`${where} threw an error: ${text}`);
    });
    page.on('console', (message) => {
        const text = toSource(message.text());
        client.log.push(`[${message.type()}] ${text}`);
        // React logs the errors it catches, as do our error boundaries, and the browser logs anything it couldn't load.
        if (message.type() === 'error') {
            const { url } = message.location();
            if (betweenGames && client !== viewscreen && /^(Failed to load resource|join error|WebSocket connection)/.test(text)) {
                return;
            }
            addProblem(`${where} logged an error: ${text}${text.startsWith('Failed to load') ? ` ${url}` : ''}`);
        }
    });
    page.on('crash', () => addProblem(`${where} crashed`));

    // A headless browser refuses to keep the screen awake, which is logged as an error. Phones don't have this anyway, as they load the game over plain http.
    if (client.page !== server.page) {
        await page.addInitScript(() => delete Navigator.prototype.wakeLock);
    }
}

/** Keeps a picture of the packaged app's page, and on a Mac, of the whole screen too, as only that has the window's frame and the menu bar. */
async function keepScreenshot(name) {
    if (!packagedApp) {
        return;
    }
    fs.mkdirSync(screenshotFolder, { recursive: true });
    await server.page.screenshot({ path: path.join(screenshotFolder, `${name}.png`) });
    if (isMac) {
        await promisify(execFile)('screencapture', ['-x', path.join(screenshotFolder, `${name}-screen.png`)])
            .catch(error => console.warn(`Couldn't take a picture of the whole screen: ${error.message}`));
    }
}

/** Waits for the packaged app's window to go in or out of fullscreen, which macOS takes a moment over. Out of it, it has a frame, but it can still be as wide as a small screen. */
const becomesFullscreen = isFullscreen => until(() => server.electronApp.evaluate(({ BrowserWindow, screen }, isFullscreen) => {
    const [window] = BrowserWindow.getAllWindows();
    const bounds = window.getBounds();
    return window.isFullScreen() === isFullscreen && (isFullscreen
        ? bounds.width === screen.getDisplayMatching(bounds).bounds.width
        : window.getContentBounds().height < bounds.height);
}, isFullscreen), () => `The window never ${isFullscreen ? 'filled the screen' : 'left fullscreen'}`);

const setFullscreen = async (isFullscreen) => {
    await server.electronApp.evaluate(({ BrowserWindow }, isFullscreen) => BrowserWindow.getAllWindows()[0].setFullScreen(isFullscreen), isFullscreen);
    await becomesFullscreen(isFullscreen);
    // macOS goes on fading from one to the other after saying that it's done, which would be in any picture.
    await wait(1500);
};

/** Tries out the Resolution setting, on a Mac, as nobody working on this has one to try it on. */
async function changeResolution() {
    const { electronApp, page } = server;
    const getState = () => page.evaluate(() => window.electronAPI.resolution.getState());
    if (!await getState()) {
        throw new Error('The app has no Resolution setting');
    }

    const seeResolution = async (resolution) => {
        await until(() => electronApp.evaluate(({ BrowserWindow, screen }, { width, height }) => {
            const { size, scaleFactor } = screen.getDisplayMatching(BrowserWindow.getAllWindows()[0].getBounds());
            return size.width * scaleFactor === width && size.height * scaleFactor === height;
        }, resolution), () => `The screen never became ${resolution.width}x${resolution.height}`);
        await becomesFullscreen(true);
    };

    // GitHub's Mac has a small screen, with nothing lower to choose, so first give its desktop a higher resolution.
    // A copy of the module does that, so that the one that the setting uses takes it for the desktop's own.
    const [original, higher] = await electronApp.evaluate(({ app, BrowserWindow }) => {
        app.focus({ steal: true });
        const main = process.mainModule;
        const file = main.constructor._resolveFilename('./macDisplays.js', main);
        const cached = main.constructor._cache[file];
        delete main.constructor._cache[file];
        const { macDisplays } = main.require(file);
        main.constructor._cache[file] = cached;

        const display = macDisplays.getDisplay(BrowserWindow.getAllWindows()[0]);
        const desktop = macDisplays.getDesktopMode(display);
        const modes = macDisplays.getModes(display).sort((a, b) => b.width - a.width);
        console.log(`The desktop is ${desktop.width}x${desktop.height}, and could be: ${modes.map(({ width, height, refreshRate }) => `${width}x${height}@${refreshRate}`).join(', ')}`);
        const higher = modes.find(mode => modes.some(({ width, height }) => width < mode.width * 0.9 && Math.abs(width / height / (mode.width / mode.height) - 1) < 0.005));
        if (!higher || !macDisplays.setMode(display, higher)) {
            throw new Error('Couldn\'t give the desktop a higher resolution');
        }
        globalThis.restoreDesktop = () => macDisplays.setMode(display, null);
        return [desktop, higher];
    });
    console.log(server.getLog().split('\n').find(line => line.startsWith('The desktop is ')));

    await seeResolution(higher);
    const { desktop, available } = await getState();
    await keepScreenshot('6-higher-resolution');

    const lower = available.at(-1);
    const tryResolution = resolution => page.evaluate(tried => window.electronAPI.resolution.try(tried), resolution);
    if (!await tryResolution(lower)) {
        throw new Error(`It wouldn't change from ${desktop.width}x${desktop.height} to ${lower.width}x${lower.height}`);
    }
    await page.evaluate(() => window.electronAPI.resolution.keep());
    // Changing the screen mustn't have the window lose its focus, or anything else that would put the screen back.
    await wait(2000);
    await seeResolution(lower);
    await keepScreenshot('7-lower-resolution');

    await setFullscreen(false);
    await until(() => electronApp.evaluate(({ screen }, { width }) => screen.getPrimaryDisplay().size.width * screen.getPrimaryDisplay().scaleFactor === width, desktop), () => 'The desktop never got its resolution back when the game left fullscreen');
    await setFullscreen(true);
    await seeResolution(lower);

    await tryResolution(desktop);
    await seeResolution(desktop);
    await electronApp.evaluate(() => globalThis.restoreDesktop());
    await seeResolution(original);
}

let currentStep;

/** Does one step of the game, unless something goes wrong anywhere in the meantime, or it takes far too long. */
async function step(description, act, limit = stepLimit) {
    currentStep = description;
    const start = performance.now();
    let timer;
    const tooSlow = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`It had taken over ${limit / 1000} seconds`)), limit);
    });
    try {
        await Promise.race([act(), stopped, tooSlow]);
    } finally {
        clearTimeout(timer);
    }
    console.log(`${((performance.now() - start) / 1000).toFixed(1).padStart(5)}s  ${description}`);
}

/** Waits for a phone to show its station, with as many cards as the server says are in its hand. */
async function showsHand(phone, { mustHaveCards }) {
    await phone.page.locator('[data-crew-header]').waitFor().catch(() => {
        throw new Error(`${describe(phone)} never showed its station`);
    });

    let shown;
    let dealt;
    await until(async () => {
        dealt = (await server.ask('hands'))[phone.name];
        // Cards that are inert have already left it, and are only being shown on their way out.
        shown = await phone.page.locator('[data-card-hand] [data-card]:not([inert] *)').count();
        return shown === dealt && (dealt > 0 || !mustHaveCards);
    }, () => `${describe(phone)} is showing ${shown} cards, and the server says there are ${dealt} in its hand`);
}

/** The menu button is only there once it's showing the game. */
const showsGame = ({ page }) => page.getByTitle('Menu', { exact: true }).waitFor();

/** How many cards the server has accepted from a phone, not counting any that were discarded, or used to charge a weapon. */
const countPlayed = ({ name }) => server.getLog().split('\n').filter(line => line.startsWith('playCard ') && line.includes(` from ${name} of ship `) && !line.includes('"targetType":"any"')).length;

/** Has the viewscreen start a new game after losing one, and the crew claim the same roles, without anyone joining again. */
async function startNewGame(phones) {
    await server.ask('lose');
    await Promise.all(phones.map(({ page }) => page.getByText('To play again').waitFor()));
    betweenGames = true;
    await viewscreen.page.getByRole('button', { name: 'New game' }).click();
    await Promise.all(phones.map(({ page }) => page.getByText('Choose your role').waitFor()));
    betweenGames = false;
    await claimRoles(phones);
}

const saveFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'all-hands-smoke-save-'));
const clients = [];
/** Whether the viewscreen has left one game, and the phones aren't all in the next. Until there is one, they keep trying to join it, and log each time that they can't. */
let betweenGames = false;
let viewscreen;
let browser;
let sustaining;
let server;

try {
    fs.rmSync(failureFolder, { recursive: true, force: true });
    fs.rmSync(screenshotFolder, { recursive: true, force: true });

    if (packagedApp) {
        await step('Start the app, and see it fill the screen', async () => {
            server = await startPackagedApp(packagedApp, { onError: addProblem });
            viewscreen = { name: 'viewscreen', page: server.page };
            await listen(viewscreen);
            await becomesFullscreen(true);
            await viewscreen.page.getByText('Start single-crew game').waitFor();
            await keepScreenshot('1-menu');
            if (isMac) {
                const quitLabel = await server.electronApp.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items.at(-1).label);
                if (quitLabel !== `Quit ${appName}`) {
                    throw new Error(`The menu says "${quitLabel}", rather than "Quit ${appName}"`);
                }
            }
        });
    } else {
        await step('Start the server', async () => {
            server = startServer(port, build, {
                execArgv: ['--enable-source-maps'],
                onError: addProblem,
                savedRunFile: path.join(saveFolder, 'single-crew.json'),
            });
            await server.ready;
        });
    }

    await step('Host a game on the viewscreen', async () => {
        browser = await chromium.launch();
        if (packagedApp) {
            await hostGame(viewscreen);
            await joinsGame(server);
            await keepScreenshot('2-lobby');
        } else {
            // These are drawn without a graphics card, so are kept small.
            viewscreen = await openViewscreen(browser, port, server, { viewport: { width: 1280, height: 720 } }, listen);
        }
    });

    let phones;
    await step('Join it on four phones', async () => {
        phones = await openPhones(browser, port, {}, listen);
    });

    await step('Claim every role', () => claimRoles(phones));

    await step(`Start the game, and go to ${encounter}`, async () => {
        await startEncounter(server, encounter);
        // Keep repairing everything, so that the ship is never lost, however badly it's flown.
        sustaining = setInterval(() => server.ask('sustain', 1000).catch(() => {}), 250);
    });

    await step('See every phone\'s hand', () => Promise.all(phones.map(phone => showsHand(phone, { mustHaveCards: true }))));
    await step('See the game on the viewscreen', () => showsGame(viewscreen));

    await step('Play cards at random', async () => {
        const start = performance.now();
        // Any one card can be refused, so each phone carries on until one isn't.
        await Promise.all(phones.map(async (phone) => {
            let lastError;
            while (performance.now() - start < seconds * 1000 || (countPlayed(phone) === 0 && performance.now() - start < (seconds + 30) * 1000)) {
                // Until it has played one, as however unlikely it is, one that kept discarding them all would fail this for no reason.
                await playCard(phone, { mayDiscard: countPlayed(phone) > 0 }).catch(error => lastError = error);
                await wait(400);
            }
            if (countPlayed(phone) === 0) {
                throw new Error(`The server didn't accept a single card from ${describe(phone)} in ${seconds + 30} seconds${lastError ? `. The last problem in playing one was: ${lastError.message}` : ''}`);
            }
        }));
        await keepScreenshot('3-game');
    }, seconds * 1000 + stepLimit);

    if (packagedApp && isMac) {
        // Only there does the window have a frame to go back to.
        await step('Leave fullscreen, and go back to it', async () => {
            await setFullscreen(false);
            await keepScreenshot('4-window');
            await setFullscreen(true);
            await keepScreenshot('5-fullscreen-again');
        });

        await step('Change the screen\'s resolution, and put it back', changeResolution);
    }

    await step('Pause and resume, and see the viewscreen carry on from where it was', async () => {
        const menuButton = await viewscreen.page.getByTitle('Menu', { exact: true }).elementHandle();
        await menuButton.click();
        await viewscreen.page.getByText('Resume game').click();
        await showsGame(viewscreen);
        if (!await menuButton.evaluate(button => button.isConnected)) {
            throw new Error('The viewscreen started again on resuming, rather than having stayed there under the menu');
        }
    });

    await step('Reload helm\'s phone, and see it get its station back', async () => {
        const [helm] = phones;
        await helm.page.reload();
        await showsHand(helm, { mustHaveCards: false });
    });

    await step('Reload the viewscreen, and see it get its game back', async () => {
        await viewscreen.page.reload();
        await hostGame(viewscreen);
        await showsGame(viewscreen);
    });

    await step('Lose, and start a new game with the same crew', async () => {
        clearInterval(sustaining);
        await startNewGame(phones);
    });

    let fight;
    await step('Play on to the first fight', async () => {
        await until(() => server.ask('playOn'), () => 'The crew never got to a fight');
        fight = await server.ask('fight');
        await Promise.all(phones.map(phone => showsHand(phone, { mustHaveCards: false })));
    });

    await step('Quit to the main menu', async () => {
        betweenGames = true;
        await viewscreen.page.getByTitle('Menu', { exact: true }).click();
        await viewscreen.page.getByText('Quit to main menu').click();
        await viewscreen.page.getByText('Your progress will be saved').waitFor();
        await viewscreen.page.getByRole('button', { name: 'OK' }).click();
        await viewscreen.page.getByText('Continue game').waitFor();
        await keepScreenshot('8-continue');
    });

    await step('Continue the game, and see every phone rejoin it', async () => {
        await viewscreen.page.getByText('Continue game').click();
        await viewscreen.page.getByText('Continuing saved game').waitFor();
        await Promise.all(phones.map(({ page }) => page.getByText('This continues your saved game').waitFor()));
        betweenGames = false;
        await keepScreenshot('9-continued-lobby');
    });

    await step('See the crew back in the same fight', async () => {
        await claimRoles(phones);
        let continued;
        await until(async () => continued = await server.ask('fight'), () => 'The saved game never started');
        if (JSON.stringify(continued) !== JSON.stringify(fight)) {
            throw new Error(`They were in ${JSON.stringify(fight)}, and are now in ${JSON.stringify(continued)}`);
        }
        await Promise.all(phones.map(phone => showsHand(phone, { mustHaveCards: false })));
        await showsGame(viewscreen);
    });

    await step('Lose that, and see that it can\'t be continued again', async () => {
        await startNewGame(phones);
        const saved = await viewscreen.page.evaluate(() => window.electronAPI.getSavedRun());
        if (saved) {
            throw new Error('The game that was lost is still saved');
        }
    });

    await step('See that nothing goes wrong afterwards', () => wait(1000));

    if (packagedApp) {
        await step('Quit, and see the app stop its server first', async () => {
            const logged = server.getLog().length;
            // Cmd+Q quits a Mac's app with its window still open. Elsewhere, closing the window is what quits it.
            await server.quit(isMac ? ({ app }) => app.quit() : ({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
            if (!server.getLog().slice(logged).includes('Stopping server')) {
                throw new Error('It never stopped its server');
            }
        });
    }

    console.log(`The smoke test passed. Cards played: ${clients.filter(client => client !== viewscreen).map(phone => `${phone.name} ${countPlayed(phone)}`).join(', ')}.`);
} catch (error) {
    // One thing going wrong often leads to another, which can say more about it.
    await wait(1000);
    process.exitCode = 1;
    await reportFailure(error);
} finally {
    clearInterval(sustaining);
    server?.stop();
    await browser?.close();
    fs.rmSync(saveFolder, { recursive: true, force: true, maxRetries: 5 });
    // Don't wait for anything that a failed step was still in the middle of.
    setTimeout(() => process.exit(), 1000).unref();
}

/** Keeps what macOS reported about the packaged app crashing, if it did, as the app can't log anything about that itself. */
async function keepCrashReports() {
    const reports = path.join(os.homedir(), 'Library', 'Logs', 'DiagnosticReports');
    const findNew = () => fs.existsSync(reports)
        ? fs.readdirSync(reports).filter(name => name.startsWith('All Hands') && fs.statSync(path.join(reports, name)).mtimeMs > performance.timeOrigin)
        : [];

    // They take a few seconds to be written.
    for (let tries = 0; tries < 20 && findNew().length === 0; tries++) {
        await wait(1000);
    }
    await wait(1000);
    for (const name of findNew()) {
        fs.copyFileSync(path.join(reports, name), path.join(failureFolder, name));
    }
}

async function reportFailure(error) {
    const lines = [`The smoke test failed, at this step: ${currentStep}`];
    if (problems.size === 0) {
        lines.push('', stripVTControlCharacters(error.message));
    }
    for (const [problem, count] of problems) {
        lines.push('', count > 1 ? `${problem}\n(${count} times)` : problem);
    }

    fs.mkdirSync(failureFolder, { recursive: true });
    fs.writeFileSync(path.join(failureFolder, 'server.log'), server?.getLog() ?? '');
    fs.writeFileSync(path.join(failureFolder, 'failure.txt'), lines.join('\n'));
    await Promise.all(clients.map(async ({ name, page, log }) => {
        fs.writeFileSync(path.join(failureFolder, `${name}.log`), log.join('\n'));
        await page.screenshot({ path: path.join(failureFolder, `${name}.png`), timeout: 5000 }).catch(() => {});
    }));

    if (packagedApp && isMac && server?.hasClosed()) {
        await keepCrashReports();
    }

    lines.push('', `Screenshots, and everything that was logged, are in ${failureFolder}`);
    console.error(lines.join('\n'));
}
