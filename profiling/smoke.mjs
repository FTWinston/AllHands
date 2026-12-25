// Plays a short game with what's been built, as it would be shipped, and fails if anything goes wrong with the server or any of the screens.
// It only checks that everything runs, never how well, how fast, or what the cards did, so that it never fails for no reason.
// Build first, with `node profiling/build.mjs --shipped`, or have `npm run test:smoke` do both. Then:
//   node profiling/smoke.mjs [--encounter=quarantineGate] [--seconds=8] [--port=<any that's free>]
// If it fails, what each screen looked like, and what they and the server logged, are left in profiling/dist/smoke-failure.
import fs from 'fs';
import { SourceMap } from 'module';
import { createServer } from 'net';
import path from 'path';
import { stripVTControlCharacters } from 'util';
import { chromium } from 'playwright';
import { claimRoles, getOptions, here, hostGame, openPhones, openViewscreen, playCard, startEncounter, startServer, until, wait } from './game.mjs';

const options = getOptions();
const port = Number(options.port ?? await getFreePort());
// This one takes far longer than this to finish, whatever anyone plays, so the crew will still be in it when they rejoin.
const encounter = options.encounter ?? 'quarantineGate';
const seconds = Number(options.seconds ?? 8);
/** No step should take more than a few seconds, even on a slow computer. */
const stepLimit = 60_000;

const root = path.resolve(here, '..');
const dist = path.join(here, 'dist', 'shipped');
const failureFolder = path.join(here, 'dist', 'smoke-failure');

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
    return text.replace(/http:\/\/127\.0\.0\.1:(\d+)\/([^\s()?]+\.js):(\d+):(\d+)/g, (location, from, file, line, column) => {
        const mapPath = path.join(dist, 'app', Number(from) === port ? 'player-ui' : 'game-ui', `${file}.map`);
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
            addProblem(`${where} logged an error: ${text}${text.startsWith('Failed to load') ? ` ${url}` : ''}`);
        }
    });
    page.on('crash', () => addProblem(`${where} crashed`));

    // A headless browser refuses to keep the screen awake, which is logged as an error. Phones don't have this anyway, as they load the game over plain http.
    await page.addInitScript(() => delete Navigator.prototype.wakeLock);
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

const clients = [];
let browser;
let sustaining;
const server = startServer(port, 'shipped', {
    execArgv: ['--enable-source-maps'],
    onError: addProblem,
});

try {
    fs.rmSync(failureFolder, { recursive: true, force: true });

    await step('Start the server', () => server.ready);

    let viewscreen;
    await step('Host a game on the viewscreen', async () => {
        browser = await chromium.launch();
        // These are drawn without a graphics card, so are kept small.
        viewscreen = await openViewscreen(browser, port, server, { viewport: { width: 1280, height: 720 } }, listen);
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
                await playCard(phone).catch(error => lastError = error);
                await wait(400);
            }
            if (countPlayed(phone) === 0) {
                throw new Error(`The server didn't accept a single card from ${describe(phone)} in ${seconds + 30} seconds${lastError ? `. The last problem in playing one was: ${lastError.message}` : ''}`);
            }
        }));
    }, seconds * 1000 + stepLimit);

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

    await step('See that nothing goes wrong afterwards', () => wait(1000));

    console.log(`The smoke test passed. Cards played: ${clients.filter(client => client !== viewscreen).map(phone => `${phone.name} ${countPlayed(phone)}`).join(', ')}.`);
} catch (error) {
    // One thing going wrong often leads to another, which can say more about it.
    await wait(1000);
    process.exitCode = 1;
    await reportFailure(error);
} finally {
    clearInterval(sustaining);
    server.stop();
    await browser?.close();
    // Don't wait for anything that a failed step was still in the middle of.
    setTimeout(() => process.exit(), 1000).unref();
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
    fs.writeFileSync(path.join(failureFolder, 'server.log'), server.getLog());
    fs.writeFileSync(path.join(failureFolder, 'failure.txt'), lines.join('\n'));
    await Promise.all(clients.map(async ({ name, page, log }) => {
        fs.writeFileSync(path.join(failureFolder, `${name}.log`), log.join('\n'));
        await page.screenshot({ path: path.join(failureFolder, `${name}.png`), timeout: 5000 }).catch(() => {});
    }));

    lines.push('', `Screenshots, and everything that was logged, are in ${failureFolder}`);
    console.error(lines.join('\n'));
}
