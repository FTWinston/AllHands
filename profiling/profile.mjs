// Plays the game with a viewscreen and four throttled phones, all headless, and reports what each of them costs.
// Build first, with `node profiling/build.mjs`. Then:
//   node profiling/profile.mjs [--encounter=quarantineGate] [--seconds=20] [--throttle=4] [--port=23700] [--build=current] [--out=<file>.json] [--profile] [--gpu]
//   node profiling/profile.mjs --soak=<encounter>,<encounter>,...    Memory after each encounter in turn, rather than timings.
// To compare a change, copy profiling/dist/current to profiling/dist/<name> before rebuilding, and pass each as --build.
// Without --gpu, everything is drawn in software by one process that all five screens share, so a phone that gets faster can slow the viewscreen down.
// With it, they're drawn by this computer's graphics card, as the viewscreen usually is, but which phones don't have.
// Timings are only worth comparing when nothing else is running. Render counts and message sizes hold up regardless.
import { fork } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const options = Object.fromEntries(process.argv.slice(2).map((argument) => {
    const [name, value = 'true'] = argument.replace(/^--/, '').split('=');
    return [name, value];
}));
const port = Number(options.port ?? 23700);
const seconds = Number(options.seconds ?? 20);
const throttle = Number(options.throttle ?? 4);
const soak = options.soak?.split(',');
const encounter = soak?.[0] ?? options.encounter ?? 'quarantineGate';
const roles = ['helm', 'tactical', 'science', 'engineer'];

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const round = (value, digits = 2) => Number(value.toFixed(digits));

function summarise(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const at = fraction => round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ?? 0);
    return { count: sorted.length, mean: round(sorted.reduce((sum, value) => sum + value, 0) / (sorted.length || 1)), p95: at(0.95), p99: at(0.99), max: at(1) };
}

/** Runs in each page before anything else: counts React's commits and which components rendered, as React's dev tools do, and times frames. */
function instrument() {
    const stats = { commits: 0, renders: {}, frames: [], longTasks: [] };
    window.profileStats = stats;
    window.resetProfile = () => Object.assign(stats, { commits: 0, renders: {}, frames: [], longTasks: [] });

    const getName = type => type?.displayName || type?.name || type?.render?.name || type?.type?.name || 'anonymous';
    const visit = (fiber, previous) => {
        // Function, class, forwardRef and memo components, that did work in this commit.
        if ([0, 1, 11, 14, 15].includes(fiber.tag) && (fiber.flags & 1)
            && (!previous || previous.memoizedProps !== fiber.memoizedProps || previous.memoizedState !== fiber.memoizedState || previous.ref !== fiber.ref)) {
            const name = getName(fiber.type);
            stats.renders[name] = (stats.renders[name] ?? 0) + 1;
        }
        if (!previous || fiber.child !== previous.child) {
            for (let child = fiber.child; child; child = child.sibling) {
                visit(child, child.alternate);
            }
        }
    };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
        supportsFiber: true,
        renderers: new Map(),
        inject: () => 1,
        onCommitFiberUnmount() {},
        onCommitFiberRoot(_id, root) {
            stats.commits++;
            visit(root.current, root.current.alternate);
        },
    };

    let last = 0;
    const frame = (time) => {
        if (last) {
            stats.frames.push(time - last);
        }
        last = time;
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    new PerformanceObserver(list => stats.longTasks.push(...list.getEntries().map(entry => entry.duration))).observe({ entryTypes: ['longtask'] });

    HTMLElement.prototype.requestFullscreen = () => Promise.resolve();
    document.exitFullscreen = () => Promise.resolve();
}

const server = fork(path.join(here, 'server.cjs'), [String(port), options.build ?? 'current'], { execArgv: ['--expose-gc'], silent: true });
const serverLog = [];
server.stdout.on('data', data => serverLog.push(String(data)));
server.stderr.on('data', data => serverLog.push(String(data)));

let nextId = 0;
const pending = new Map();
let serverError = null;
/** Nothing asked of the server will be answered now. */
const serverFailed = (error) => {
    serverError = error;
    for (const { reject } of pending.values()) {
        reject(error);
    }
    pending.clear();
};
const ready = new Promise((resolve, reject) => {
    server.on('exit', (code) => {
        const error = new Error(`Server exited (${code}): ${serverLog.join('').slice(-2000)}`);
        reject(error);
        serverFailed(error);
    });
    server.on('message', (message) => {
        if (message.ready) {
            resolve();
        } else if (pending.has(message.id)) { // Colyseus sends a message of its own.
            const { resolve: done, reject: fail } = pending.get(message.id);
            pending.delete(message.id);
            if (message.error) {
                fail(new Error(message.error));
            } else {
                done(message.result);
            }
        }
    });
});
const ask = (command, argument) => new Promise((resolve, reject) => {
    if (serverError) {
        reject(serverError);
        return;
    }
    const id = nextId++;
    pending.set(id, { resolve, reject });
    server.send({ id, command, argument });
});

/** A client's page, along with the connection to its browser that throttles and measures it. */
async function openClient(browser, name, url, contextOptions, setUp) {
    const context = await browser.newContext(contextOptions);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.addInitScript(instrument);
    if (setUp) {
        await page.addInitScript(setUp, port);
    }

    const session = await context.newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Performance.enable');
    const received = [];
    session.on('Network.webSocketFrameReceived', ({ response }) => {
        received.push(response.opcode === 2 ? Buffer.byteLength(response.payloadData, 'base64') : response.payloadData.length);
    });

    await page.goto(url);
    return { name, page, session, errors, received };
}

async function getMetrics({ session }) {
    const { metrics } = await session.send('Performance.getMetrics');
    return Object.fromEntries(metrics.map(metric => [metric.name, metric.value]));
}

/** How long the browser's graphics process has been busy, in seconds. It has one for every page, so there's no telling which of them that was for. */
async function getGraphicsTime(browserSession) {
    const { processInfo } = await browserSession.send('SystemInfo.getProcessInfo');
    return processInfo.filter(({ type }) => type === 'GPU').reduce((sum, { cpuTime }) => sum + cpuTime, 0);
}

/** Drags a random card out of the player's hand, onto a random one of the places that will take it. */
async function playCard({ page }) {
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

let browser;
const result = { build: options.build ?? 'current', encounter, seconds, throttle, gpu: !!options.gpu };

try {
    await ready;
    browser = await chromium.launch({
        ...options.gpu && { channel: 'chromium' }, // Only the full browser, not the cut-down one that's usual without a window, can use it.
        args: [
            '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
            ...options.gpu ? ['--enable-gpu', '--ignore-gpu-blocklist'] : [],
        ],
    });

    // The viewscreen hosts the game, so has to be there first.
    const viewscreen = await openClient(browser, 'viewscreen', `http://127.0.0.1:${port + 1}/`, { viewport: { width: 1920, height: 1080 } }, (serverPort) => {
        window.electronAPI = {
            getClientConfig: async () => ({}),
            startServer: async () => ({ ip: '127.0.0.1', port: serverPort }),
            stopServer: async () => {},
            quit: () => {},
        };
    });
    await viewscreen.page.getByText('Start single-crew game').click();
    for (let tries = 0; !serverLog.join('').includes('ship joined'); tries++) {
        if (tries > 100) {
            throw new Error('The viewscreen never joined');
        }
        await wait(100);
    }

    const phones = await Promise.all(roles.map(role => openClient(browser, role, `http://127.0.0.1:${port}/`, { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625 })));
    const clients = [viewscreen, ...phones];

    for (const [index, { page }] of phones.entries()) {
        const cards = page.locator('[data-card-hand] [data-card]');
        await cards.nth(3).waitFor({ timeout: 15_000 });
        const box = await cards.nth(index).boundingBox();
        const x = box.x + box.width * 0.25;
        await page.mouse.move(x, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(x, 100, { steps: 10 });
        await page.mouse.up();
    }

    // The game starts by itself once every role is claimed, after a countdown.
    for (let tries = 0; !await ask('load', encounter); tries++) {
        if (tries > 150) {
            throw new Error(`Couldn't start encounter ${encounter}`);
        }
        await wait(100);
    }

    // Wait for the station screens, whose code is loaded once the game starts, then for the fight to get going.
    await Promise.all(phones.map(({ page }) => page.locator('[data-card-hand] [data-card]').first().waitFor({ timeout: 20_000 })));
    await wait(4000);
    result.state = await ask('sustain');

    let playing = true;
    const play = async (client) => {
        while (playing) {
            await playCard(client).catch(() => {});
            await wait(1500);
        }
    };
    const players = Promise.all(phones.map(play));
    const sustaining = setInterval(() => ask('sustain').catch(() => {}), 1000);

    if (soak) {
        // Browsers' collected heap and DOM nodes, and the server's heap, after each encounter in turn.
        result.soak = [];
        for (const [index, encounterId] of soak.entries()) {
            if (index > 0) {
                if (!await ask('load', encounterId)) {
                    throw new Error(`Couldn't load encounter ${encounterId}`);
                }
            }
            await wait(seconds * 1000);
            const memory = { encounterId, server: round(await ask('memory') / 2 ** 20) };
            await Promise.all(clients.map(async (client) => {
                await client.session.send('HeapProfiler.collectGarbage');
                const metrics = await getMetrics(client);
                memory[client.name] = { heap: round(metrics.JSHeapUsedSize / 2 ** 20), nodes: metrics.Nodes, listeners: metrics.JSEventListeners };
            }));
            result.soak.push(memory);
        }
    } else {
        await Promise.all(phones.map(({ session }) => session.send('Emulation.setCPUThrottlingRate', { rate: throttle })));
        await wait(1000);
        await ask('reset');
        await Promise.all(clients.map(async (client) => {
            if (options.profile) {
                await client.session.send('Profiler.enable');
                await client.session.send('Profiler.start');
            }
            await client.page.evaluate(() => window.resetProfile());
            client.received.length = 0;
            client.before = await getMetrics(client);
        }));
        const browserSession = await browser.newBrowserCDPSession();
        const graphicsBefore = { busy: await getGraphicsTime(browserSession), at: performance.now() };

        await wait(seconds * 1000);

        // Each page's own figures only cover its main thread, not what it has the graphics process do.
        const graphicsBusy = await getGraphicsTime(browserSession) - graphicsBefore.busy;
        result.graphicsProcess = { msPerSecond: round(graphicsBusy * 1_000_000 / (performance.now() - graphicsBefore.at), 1), covers: 'all five screens together' };

        result.clients = {};
        await Promise.all(clients.map(async (client) => {
            const after = await getMetrics(client);
            const stats = await client.page.evaluate(() => window.profileStats);
            const elapsed = after.Timestamp - client.before.Timestamp;
            /** How much of each second went on something, in milliseconds. */
            const perSecond = name => round((after[name] - client.before[name]) * 1000 / elapsed, 1);
            result.clients[client.name] = {
                frames: summarise(stats.frames),
                fps: round(stats.frames.length / elapsed, 1),
                longTasks: summarise(stats.longTasks),
                msPerSecond: { all: perSecond('TaskDuration'), script: perSecond('ScriptDuration'), layout: perSecond('LayoutDuration'), style: perSecond('RecalcStyleDuration') },
                domNodes: after.Nodes,
                commitsPerSecond: round(stats.commits / elapsed, 1),
                rendersPerSecond: round(Object.values(stats.renders).reduce((sum, count) => sum + count, 0) / elapsed, 0),
                topRenders: Object.fromEntries(Object.entries(stats.renders).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([name, count]) => [name, round(count / elapsed, 1)])),
                messages: { ...summarise(client.received), kbPerSecond: round(client.received.reduce((sum, size) => sum + size, 0) / 1024 / elapsed, 1) },
                errors: client.errors,
            };
            if (options.profile) {
                const { profile } = await client.session.send('Profiler.stop');
                client.selfTime = getSelfTimes(profile);
                result.clients[client.name].selfTime = client.selfTime;
            }
        }));
        const { ticks, patches } = await ask('stats');
        result.server = { tickMs: summarise(ticks), patchMs: summarise(patches) };
    }

    clearInterval(sustaining);
    playing = false;
    await players;
    result.endState = await ask('sustain');
    if (options.screenshots) {
        fs.mkdirSync(options.screenshots, { recursive: true });
        await Promise.all(clients.map(({ name, page }) => page.screenshot({ path: path.join(options.screenshots, `${name}.png`) })));
    }
} finally {
    await browser?.close();
    server.removeAllListeners('exit');
    server.kill();
}

/** The functions that took the most time themselves, as a percentage of the time that wasn't idle. */
function getSelfTimes({ nodes, samples, timeDeltas }) {
    const byId = new Map(nodes.map(node => [node.id, node]));
    const totals = new Map();
    let busy = 0;
    samples.forEach((id, index) => {
        const { functionName, url, lineNumber } = byId.get(id).callFrame;
        if (functionName === '(idle)') {
            return;
        }
        const name = url ? `${functionName || 'anonymous'} ${path.basename(url)}:${lineNumber + 1}` : functionName;
        totals.set(name, (totals.get(name) ?? 0) + timeDeltas[index]);
        busy += timeDeltas[index];
    });
    return Object.fromEntries([...totals].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, time]) => [name, `${round(time * 100 / busy, 1)}%`]));
}

const output = JSON.stringify(result, null, 2);
if (options.out) {
    fs.mkdirSync(path.dirname(options.out), { recursive: true });
    fs.writeFileSync(options.out, output);
}
console.log(output);
