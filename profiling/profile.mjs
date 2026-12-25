// Plays the game with a viewscreen and four throttled phones, all headless, and reports what each of them costs.
// Build first, with `node profiling/build.mjs`. Then:
//   node profiling/profile.mjs [--encounter=quarantineGate] [--seconds=20] [--throttle=4] [--port=23700] [--build=current] [--out=<file>.json] [--profile] [--gpu]
//   node profiling/profile.mjs --soak=<encounter>,<encounter>,...    Memory after each encounter in turn, rather than timings.
// To compare a change, copy profiling/dist/current to profiling/dist/<name> before rebuilding, and pass each as --build.
// Without --gpu, everything is drawn in software by one process that all five screens share, so a phone that gets faster can slow the viewscreen down.
// With it, they're drawn by this computer's graphics card, as the viewscreen usually is, but which phones don't have.
// Timings are only worth comparing when nothing else is running. Render counts and message sizes hold up regardless.
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { claimRoles, getOptions, openPhones, openViewscreen, playCard, startEncounter, startServer, wait } from './game.mjs';

const options = getOptions();
const port = Number(options.port ?? 23700);
const seconds = Number(options.seconds ?? 20);
const throttle = Number(options.throttle ?? 4);
const soak = options.soak?.split(',');
const encounter = soak?.[0] ?? options.encounter ?? 'quarantineGate';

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
}

const server = startServer(port, options.build ?? 'current', { execArgv: ['--expose-gc'] });
const { ask } = server;

/** Adds what measures and throttles a client's page to it: our own script, and a connection to its browser. */
async function measure(client) {
    const { page } = client;
    client.errors = [];
    page.on('pageerror', error => client.errors.push(String(error)));
    await page.addInitScript(instrument);

    client.session = await page.context().newCDPSession(page);
    await client.session.send('Network.enable');
    await client.session.send('Performance.enable');
    client.received = [];
    client.session.on('Network.webSocketFrameReceived', ({ response }) => {
        client.received.push(response.opcode === 2 ? Buffer.byteLength(response.payloadData, 'base64') : response.payloadData.length);
    });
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

let browser;
const result = { build: options.build ?? 'current', encounter, seconds, throttle, gpu: !!options.gpu };

try {
    await server.ready;
    browser = await chromium.launch({
        ...options.gpu && { channel: 'chromium' }, // Only the full browser, not the cut-down one that's usual without a window, can use it.
        args: [
            '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
            ...options.gpu ? ['--enable-gpu', '--ignore-gpu-blocklist'] : [],
        ],
    });

    const viewscreen = await openViewscreen(browser, port, server, { viewport: { width: 1920, height: 1080 } }, measure);
    const phones = await openPhones(browser, port, { deviceScaleFactor: 2.625 }, measure);
    const clients = [viewscreen, ...phones];

    await claimRoles(phones);
    await startEncounter(server, encounter);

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
    server.stop();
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
