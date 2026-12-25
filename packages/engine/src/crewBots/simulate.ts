import { ClockTimer } from '@colyseus/timer';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { Campaign } from 'src/campaign/Campaign';
import { playerFactionId } from 'src/campaign/factions';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { IdPool } from 'src/classes/IdPool';
import { RunRecorder } from 'src/runLog/RunRecorder';
import { GameState } from 'src/state/GameState';
import { PlayerShip } from 'src/state/PlayerShip';
import { seededRandom } from 'src/utils/seededRandom';
import { getHostileShips } from 'src/utils/shipQueries';
import { createCrew, type BotWorld } from './CrewBot';
import { CrewTalk } from './crewTalk';
import { tickDelayed } from './MockUp';
import { sendCommand } from './sendCommand';
import { CardTracker } from './tracker';
import type { RunConfig, RunOutcome, RunResult } from './types';
import type { PlayerShipSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import type { RunLog } from 'src/runLog/RunLog';
import type { AiShip } from 'src/state/AiShip';

const tickMs = 50;
/** How long it takes one crew member to say something to another. */
const talkDelayMs = 1500;
/** How long it takes to read what's asked over comms and agree an answer. */
const answerDelayMs = 5000;
/** A run with nothing played and no damage done either way for this long is reported as stalled. */
const stallMs = 90_000;

/**
 * Plays one encounter from start to finish with a bot at every station, on simulated time.
 * The same config always gives the same result. Content must have been registered first.
 * It can be written to a log as well, just as a real game is.
 */
export function simulate(config: RunConfig, runLog?: RunLog): RunResult {
    const problems: Record<string, number> = {};
    const report = (problem: string) => {
        problems[problem] = (problems[problem] ?? 0) + 1;
    };

    // What the engine logs as errors is a sign of a bug; the rest is running commentary, which would drown the output.
    const { log, warn, error } = console;
    console.log = console.warn = () => {};
    console.error = (...args: unknown[]) => report(`console.error: ${args.map(arg => (arg instanceof Error ? `${arg.message} ${arg.stack?.split('\n')[1]?.trim() ?? ''}` : String(arg))).join(' ')}`);

    try {
        return run(config, problems, report, runLog);
    } finally {
        Object.assign(console, { log, warn, error });
    }
}

function run(config: RunConfig, problems: Record<string, number>, report: (problem: string) => void, runLog?: RunLog): RunResult {
    // The room's clock only drives delayed calls here, which are moved on by hand, so no real time is involved.
    const clock = new ClockTimer(false);
    const state = new GameState(new IdPool(), clock, 1, seededRandom(config.seed));
    state.currentTime = 100_000;
    state.sceneChangeDelay = 0;
    state.gameStatus = 'active';
    state.initFactions([{ id: playerFactionId }], playerFactionId);

    const setup: PlayerShipSetupInfo = { ...playerShipSetup };
    for (const role of crewRoleNames) {
        Object.assign(setup, { [role]: { ...playerShipSetup[role], cards: config.decks[role] } });
    }
    const ship = new PlayerShip(state, setup);
    state.add(ship);

    const campaign = new Campaign(state);
    const recorder = runLog && new RunRecorder(runLog, campaign, { runId: `${config.encounterId}-${config.seed}`, source: 'dev', seed: config.seed });
    campaign.start();

    const tracker = new CardTracker(ship);
    const bot: BotWorld = { state, campaign, ship, tracker, talk: new CrewTalk(talkDelayMs), random: seededRandom(config.seed + 7919), skill: config.skill, decks: config.decks, tryEverything: config.tryEverything, report, recorder };
    const trace: string[] = [];
    if (config.trace) {
        const from = state.currentTime;
        bot.note = (role, line) => {
            const now = state.currentTime;
            const own = ship.getPosition(now);
            const hostiles = getHostileShips(state).map((hostile) => {
                const at = hostile.getPosition(now);
                return `${hostile.name} ${hostile.hullState.health}+${hostile.hullState.shield} at ${Math.round(Math.hypot(at.x - own.x, at.y - own.y))}`;
            });
            trace.push(`${((now - from) / 1000).toFixed(1)}s ${role} [power ${ship.getCrewSystem(role).powerLevel}; hull ${ship.hullState.health}+${ship.hullState.shield}; ${hostiles.join(', ')}] ${line}`);
        };
    }

    const result: RunResult = {
        encounterId: config.encounterId,
        elite: config.elite,
        seed: config.seed,
        outcome: 'timeout',
        score: 0,
        seconds: 0,
        hullTaken: 0,
        shieldTaken: 0,
        systemDamageTaken: 0,
        damageDealt: 0,
        cards: tracker.tallies,
        prompts: [],
        problems,
        trace,
    };

    const start = state.currentTime;
    try {
        if (!campaign.devLoadEncounter(config.encounterId, config.elite)) {
            throw new Error(`No such encounter: ${config.encounterId}`);
        }
        result.outcome = play(bot, config, result, report);
        if (result.outcome === 'success') {
            result.score = campaign.activeEncounter?.score ?? 1;
        }
    } catch (error) {
        result.outcome = 'crash';
        report(`exception: ${error instanceof Error ? error.stack?.split('\n').slice(0, 4).join(' | ') : String(error)}`);
    }

    tracker.finish();
    recorder?.close();
    result.seconds = (state.currentTime - start) / 1000;
    return result;
}

function play(bot: BotWorld, config: RunConfig, result: RunResult, report: (problem: string) => void): RunOutcome {
    const { state, campaign, ship, tracker } = bot;
    const crew = createCrew(bot);
    const clock = (state as unknown as { clock: ClockTimer }).clock;
    const start = state.currentTime;

    const systemHealth = () => crewRoleNames.reduce((total, role) => total + ship.getCrewSystem(role).health, 0);
    let previous = { hull: ship.hullState.health, shield: ship.hullState.shield, systems: systemHealth() };
    const hostiles = new Map<AiShip, number>();
    const asking = { question: '', since: 0 };
    let lastActivity = start;
    let activity = 0;

    /** Note what's been lost since the last tick, on both sides. */
    const measure = () => {
        const current = { hull: ship.hullState.health, shield: ship.hullState.shield, systems: systemHealth() };
        const taken = { hull: Math.max(0, previous.hull - current.hull), shield: Math.max(0, previous.shield - current.shield) };
        result.hullTaken += taken.hull;
        result.shieldTaken += taken.shield;
        result.systemDamageTaken += Math.max(0, previous.systems - current.systems);
        previous = current;

        for (const hostile of getHostileShips(state)) {
            if (!hostiles.has(hostile)) {
                hostiles.set(hostile, hostile.hullState.health + hostile.hullState.shield);
            }
        }
        // Ships that have just been destroyed are no longer in the game, but their final state still says so.
        let dealt = 0;
        for (const [hostile, before] of hostiles) {
            const now = Math.max(0, hostile.hullState.health) + Math.max(0, hostile.hullState.shield);
            dealt += Math.max(0, before - now);
            hostiles.set(hostile, now);
        }
        result.damageDealt += dealt;

        if (dealt > 0 || taken.hull > 0 || taken.shield > 0) {
            lastActivity = state.currentTime;
        }
    };

    measure();
    let stalled = false;

    while (state.currentTime - start < config.maxSeconds * 1000) {
        state.tick(tickMs);
        tickDelayed(clock, tickMs);

        measure();
        if (!state.encounter) {
            return 'lost';
        }
        if (state.encounter.outcome) {
            return state.encounter.outcome;
        }

        const asked = state.prompt;
        if ((asked?.text ?? '') !== asking.question) {
            Object.assign(asking, { question: asked?.text ?? '', since: state.currentTime });
            if (asked) {
                result.prompts.push({ question: asked.text, answer: null });
            }
        } else if (asked && config.answers !== 'default' && state.currentTime - asking.since >= answerDelayMs) {
            const options = [...asked.options];
            const option = config.answers === 'first' ? options[0] : bot.random.pick(options);
            if (sendCommand(state, campaign, ship, 'tactical', 'answerPrompt', { optionId: option.id }, bot.recorder)) {
                result.prompts[result.prompts.length - 1].answer = option.id;
            }
        }

        for (const member of crew) {
            member.update();
        }
        tracker.sweep();

        const actions = Object.values(tracker.tallies).reduce((total, tally) => total + tally.played + tally.spent + tally.shots, 0);
        if (actions > activity) {
            activity = actions;
            lastActivity = state.currentTime;
        }
        if (!stalled && state.currentTime - lastActivity >= stallMs) {
            stalled = true;
            report(`stalled: nothing played and no damage either way for ${stallMs / 1000}s`);
        }
    }

    return 'timeout';
}
