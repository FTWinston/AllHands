// The crew bots' command line: see docs/crew-bots.md. Built and started by packages/engine/crewBots.mjs.
import { fork, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { engineContent } from 'content/content.engine';
import { sectorThemes } from 'src/campaign/sectorThemes';
import { registerEngineContent } from 'src/content/registerEngineContent';
import { getDevEncounterList } from 'src/encounters/EncounterRegistry';
import { buildDecks } from './decks';
import { formatReport, summarise } from './report';
import { simulate } from './simulate';
import type { AnswerPolicy, RunConfig, RunResult } from './types';

/** The most worker processes a run is spread over, so as to leave the machine usable. */
const maxWorkers = 4;
/** A single run taking this long in real time is taken to be stuck, and its worker stopped. */
const hungRunMs = 120_000;

const usage = `Usage: npm run crew-bots -- [options]
  --encounter <ids>   Comma-separated encounter ids (id:elite for the elite form), "sector1", or "all". Default: sector1.
  --elite             Use every encounter's elite form, where it has one.
  --runs <n>          Runs of each encounter, on consecutive seeds. Default: 5.
  --seed <n>          The first seed. Default: 1.
  --skill <0-1>       How quickly and well the bots play. Default: 0.7.
  --deck <role=deck>  A station's deck: starting, tag:<synergy tag>, or cards:<type>,<type>. Repeatable.
  --answers <policy>  What to answer over comms: first, random, or default (leave it). Default: first.
  --max-seconds <n>   Game time before an undecided run is given up on. Default: 360.
  --try-everything    Also play cards the bots can see no good in, to flush out bugs. Not for balance.
  --trace             Print everything each bot does. Best with one encounter and --runs 1.
  --workers <n>       Worker processes, at most ${maxWorkers}.
  --out <dir>         Where to write report.md and report.json. Default: crew-bot-reports.`;

registerEngineContent(engineContent);

if (process.argv.includes('--worker')) {
    process.on('message', (config: RunConfig) => process.send!(simulate(config)));
} else {
    main().catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    });
}

function parseEncounters(spec: string, elite: boolean): { id: string; elite: boolean }[] {
    const known = getDevEncounterList();
    const sector = /^sector(\d+)$/.exec(spec);
    let ids: string[];

    if (spec === 'all') {
        ids = known.filter(info => info.kind === 'combat' || info.kind === 'boss').map(info => info.id);
    } else if (sector) {
        const theme = sectorThemes[Number(sector[1]) - 1];
        if (!theme) {
            throw new Error(`No ${spec}`);
        }
        ids = [...new Set([...theme.encounters.early, ...theme.encounters.late, theme.bossEncounterId])];
    } else {
        ids = spec.split(',');
    }

    return ids.map((entry) => {
        const [id, form] = entry.split(':');
        const info = known.find(candidate => candidate.id === id);
        if (!info || id === 'cardRange') {
            throw new Error(`Can't run encounter "${id}". There are: ${known.filter(i => i.id !== 'cardRange').map(i => i.id).join(', ')}`);
        }
        return { id, elite: (elite || form === 'elite') && info.hasElite };
    });
}

/** Runs every config in worker processes, giving the results in the configs' order, whichever finished first. */
function runAll(configs: RunConfig[], workers: number): Promise<RunResult[]> {
    const results: RunResult[] = [];
    let next = 0;
    let done = 0;

    return new Promise((resolveAll) => {
        const startWorker = () => {
            const child: ChildProcess = fork(process.argv[1], ['--worker']);
            let index = -1;
            let watchdog: ReturnType<typeof setTimeout>;

            const failed = (problem: string) => {
                const { encounterId, elite, seed } = configs[index];
                return {
                    encounterId, elite, seed, outcome: 'crash' as const, seconds: 0, hullTaken: 0, shieldTaken: 0, systemDamageTaken: 0, damageDealt: 0,
                    cards: {}, prompts: [], problems: { [problem]: 1 }, trace: [],
                };
            };

            const finish = (result: RunResult) => {
                clearTimeout(watchdog);
                results[index] = result;
                index = -1;
                if (++done === configs.length) {
                    resolveAll(results);
                }
            };

            const give = () => {
                if (next >= configs.length) {
                    child.kill();
                    return;
                }
                index = next++;
                watchdog = setTimeout(() => {
                    finish(failed(`hung: still running after ${hungRunMs / 1000}s of real time`));
                    child.kill();
                    startWorker();
                }, hungRunMs);
                child.send(configs[index]);
            };

            child.on('message', (result: RunResult) => {
                finish(result);
                give();
            });
            child.on('exit', (code) => {
                if (index !== -1 && code !== null && code !== 0) {
                    finish(failed(`worker exited with code ${code}`));
                    startWorker();
                }
            });
            give();
        };

        for (let i = 0; i < Math.min(workers, configs.length); i++) {
            startWorker();
        }
    });
}

async function main() {
    const { values } = parseArgs({
        options: {
            'encounter': { type: 'string', default: 'sector1' },
            'elite': { type: 'boolean', default: false },
            'runs': { type: 'string', default: '5' },
            'seed': { type: 'string', default: '1' },
            'skill': { type: 'string', default: '0.7' },
            'deck': { type: 'string', multiple: true, default: [] },
            'answers': { type: 'string', default: 'first' },
            'max-seconds': { type: 'string', default: '360' },
            'workers': { type: 'string', default: String(Math.min(maxWorkers, availableParallelism())) },
            'out': { type: 'string', default: 'crew-bot-reports' },
            'try-everything': { type: 'boolean', default: false },
            'trace': { type: 'boolean', default: false },
            'help': { type: 'boolean', default: false },
        },
    });

    if (values.help) {
        console.log(usage);
        return;
    }

    const number = (name: 'runs' | 'seed' | 'skill' | 'max-seconds' | 'workers') => {
        const value = Number(values[name]);
        if (!Number.isFinite(value) || value < 0) {
            throw new Error(`--${name} should be a number\n${usage}`);
        }
        return value;
    };

    if (!['first', 'random', 'default'].includes(values.answers)) {
        throw new Error(usage);
    }

    const deckSpecs: Partial<Record<CrewRoleName, string>> = {};
    for (const entry of values.deck) {
        const [role, ...rest] = entry.split('=');
        if (!(crewRoleNames as readonly string[]).includes(role)) {
            throw new Error(`No such station: ${role}\n${usage}`);
        }
        deckSpecs[role as CrewRoleName] = rest.join('=');
    }

    const decks = buildDecks(deckSpecs);
    const skill = Math.min(1, number('skill'));
    const configs: RunConfig[] = parseEncounters(values.encounter, values.elite).flatMap(({ id, elite }) =>
        Array.from({ length: number('runs') }, (_, run) => ({
            encounterId: id, elite, seed: number('seed') + run, skill, decks, answers: values.answers as AnswerPolicy, maxSeconds: number('max-seconds'), tryEverything: values['try-everything'], trace: values.trace,
        })));

    const started = Date.now();
    const results = await runAll(configs, Math.max(1, Math.min(maxWorkers, number('workers'))));
    const report = summarise(results);

    const heading = [
        `Skill ${skill}, ${values.runs} run(s) each from seed ${values.seed}, answers: ${values.answers}${values['try-everything'] ? ', trying everything' : ''}.`,
        ...crewRoleNames.map(role => `- ${role}: ${decks[role].join(', ')}`),
    ].join('\n');

    const out = resolve(process.env.INIT_CWD ?? process.cwd(), values.out);
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'report.md'), formatReport(report, heading));
    writeFileSync(join(out, 'report.json'), JSON.stringify({ report, results }, null, 1));

    console.log(formatReport(report, heading));
    for (const result of results.filter(candidate => candidate.trace.length > 0)) {
        console.log(`\n## ${result.encounterId} seed ${result.seed}\n${result.trace.join('\n')}`);
    }
    console.log(`${configs.length} runs in ${Math.round((Date.now() - started) / 1000)}s. Written to ${out}`);
}
