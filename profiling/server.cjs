// Runs a build of the engine from profiling/dist without Electron, timing each tick and patch. Started by game.mjs, which talks to it over IPC.
// Usage: node --expose-gc profiling/server.cjs <port> [build]
const os = require('os');
const path = require('path');
const util = require('util');
const Module = require('module');

const [port, build = 'current'] = process.argv.slice(2);
const dist = path.join(__dirname, 'dist', build);

// Never the real docs/card-range.json.
process.env.CARD_RANGE_FILE = path.join(os.tmpdir(), `all-hands-profile-card-range-${port}.json`);
process.resourcesPath = dist;

const load = Module._load;
Module._load = function (request, ...rest) {
    return request === 'electron' ? { app: { isPackaged: true } } : load.call(this, request, ...rest);
};

// Errors that the game catches, so as to carry on, are only ever logged, so pass those on.
const { error: logError } = console;
console.error = (...args) => {
    logError(...args);
    process.send({ loggedError: util.format(...args) });
};

const { Room, matchMaker } = require('@colyseus/core');
const express = require('express');

let ticks = [];
let patches = [];

const { setTimestep, broadcastPatch } = Room.prototype;
Room.prototype.setTimestep = function (callback, ...rest) {
    return setTimestep.call(this, callback && ((...args) => {
        const start = performance.now();
        callback(...args);
        ticks.push(performance.now() - start);
    }), ...rest);
};
Room.prototype.broadcastPatch = function (...args) {
    const start = performance.now();
    const result = broadcastPatch.apply(this, args);
    patches.push(performance.now() - start);
    return result;
};

const getRoom = async () => matchMaker.getLocalRoomById((await matchMaker.query({}))[0].roomId);

/** An encounter's id, and whether it's the elite form that's wanted, from `id` or `id:elite`. */
function parseEncounter(encounter) {
    const [id, form] = encounter.split(':');
    return [id, form === 'elite'];
}

const crewSystems = ['helm', 'tactical', 'science', 'engineer'];

const commands = {
    reset() {
        ticks = [];
        patches = [];
    },
    stats: () => ({ ticks, patches }),
    memory() {
        global.gc();
        global.gc();
        return process.memoryUsage().heapUsed;
    },
    /** Moves the game on to an encounter, as the dev tools' launcher does. False if the game hasn't started yet, or there's no such encounter. */
    async load(encounterId) {
        return !!(await getRoom()).campaign?.devLoadEncounter(...parseEncounter(encounterId));
    },
    /** Repairs cards in each of the crew's systems, just one unless told otherwise, which called often enough keeps their ship alive, so that every run measures a busy fight. */
    async sustain(cards = 1) {
        const room = await getRoom();
        for (const crew of room.state.crews.values()) {
            for (const name of ['hull', 'reactor', ...crewSystems]) {
                crew.ship?.getSystem(name)?.adjustHealth(cards);
            }
        }
        return { status: room.state.gameStatus, phase: room.state.phase, objects: room.state.objects?.size, outcome: room.state.encounter?.outcome ?? null };
    },
    /** How many cards each station has in its hand. */
    async hands() {
        const [crew] = (await getRoom()).state.crews.values();
        return Object.fromEntries(crewSystems.map(name => [name, crew.ship?.getSystem(name)?.hand.length ?? 0]));
    },
};

process.on('message', async ({ id, command, argument }) => {
    try {
        process.send({ id, result: await commands[command](argument) });
    } catch (error) {
        process.send({ id, error: String(error?.stack ?? error) });
    }
});
process.on('disconnect', () => process.exit());

const { startServer } = require(path.join(dist, 'engine.cjs'));

// The viewscreen is a file in the real app, but modules can't load from file:// in a browser, so serve it.
express().use(express.static(path.join(dist, 'app', 'game-ui'))).listen(Number(port) + 1);

startServer({
    ipAddress: '127.0.0.1',
    httpPort: Number(port),
    pingInterval: 1000,
    tickRate: 20,
    patchRate: 20,
    simulateLatencyMs: 0,
    multiship: false,
    timeScale: 1,
}).then(() => process.send({ ready: true }));
