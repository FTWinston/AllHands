// The command line for the report on logs of runs: see docs/run-logs.md. Built and started by packages/engine/runReport.mjs.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { getTimestamp, writeReport } from 'src/reports/reportFiles';
import { readRunLog } from './readRunLog';
import { formatRunReport, formatRuns, summariseRuns } from './runReport';
import { getCautions, joinContinuedRuns, selectRuns, type NamedRun, type Selection } from './selectRuns';
import type { RunSource } from 'common-data/types/ServerConfig';

const allSources: readonly RunSource[] = ['dev', 'test', 'real'];

const usage = `Usage: npm run run-report -- [options] [logs or folders of them]
  Reads the logs in run-logs (or RUN_LOG_DIR), unless given others.
  --source <list>    Which runs to count: any of ${allSources.join(', ')}, separated by commas. Default: test,real.
  --content <hash>   Only count runs with this content, or "all". Default: the same as the latest run's.
  --out <dir>        Where to write report.md and report.json. Default: a new folder in run-log-reports.`;

try {
    main();
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
}

function findLogs(place: string): string[] {
    const stats = statSync(place, { throwIfNoEntry: false });
    if (!stats) {
        throw new Error(`There's nothing at ${place}`);
    }

    return stats.isDirectory()
        ? readdirSync(place).filter(file => file.endsWith('.jsonl')).map(file => join(place, file))
        : [place];
}

function countReasons(leftOut: Selection['leftOut']): string[] {
    const counts = new Map<string, number>();
    for (const { reason } of leftOut) {
        counts.set(reason, (counts.get(reason) ?? 0) + 1);
    }
    return [...counts].map(([reason, count]) => `- ${count}: ${reason}`);
}

function main() {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: {
            source: { type: 'string', default: 'test,real' },
            content: { type: 'string', default: 'latest' },
            out: { type: 'string' },
            help: { type: 'boolean', default: false },
        },
    });

    if (values.help) {
        console.log(usage);
        return;
    }

    const sources = values.source.split(',') as RunSource[];
    const unknown = sources.find(source => !allSources.includes(source));
    if (unknown !== undefined) {
        throw new Error(`No such source: "${unknown}"\n${usage}`);
    }

    // npm runs this from the root of the repository, wherever it was asked to from.
    const startedFrom = process.env.INIT_CWD ?? process.cwd();
    const places = positionals.length > 0 ? positionals.map(place => resolve(startedFrom, place)) : [resolve(process.env.RUN_LOG_DIR ?? 'run-logs')];

    const candidates: NamedRun[] = [];
    const unreadable: Selection['leftOut'] = [];
    for (const file of new Set(places.flatMap(findLogs))) {
        const name = basename(file, '.jsonl');
        try {
            candidates.push({ name, run: readRunLog(readFileSync(file, 'utf8')) });
        } catch (error) {
            unreadable.push({ name, reason: `couldn't be read: ${error instanceof Error ? error.message : String(error)}` });
        }
    }

    const { runs, leftOut } = selectRuns(candidates, { sources, content: values.content });
    leftOut.push(...unreadable);

    if (runs.length === 0) {
        throw new Error([`No runs to report on in ${places.join(', ')}`, ...(leftOut.length > 0 ? ['Left out:', ...countReasons(leftOut)] : []), '', usage].join('\n'));
    }

    const runCount = joinContinuedRuns(runs).length;
    const heading = [
        `${runCount} run(s) counted${runCount < runs.length ? `, from ${runs.length} logs, as some were saved and continued` : ''}, and ${leftOut.length} log(s) left out.`,
        ...getCautions(runs).map(caution => `**Careful:** ${caution}`),
        ...(leftOut.length > 0 ? [`Left out:\n\n${countReasons(leftOut).join('\n')}`] : []),
        '## Runs',
        formatRuns(runs),
    ].join('\n\n');

    const report = summariseRuns(runs.map(({ run }) => run));
    const markdown = formatRunReport(report, heading);
    const out = values.out === undefined ? resolve('run-log-reports', getTimestamp()) : resolve(startedFrom, values.out);
    writeReport(out, markdown, { runs: runs.map(({ name, run }) => ({ name, started: run.started, end: run.end })), leftOut, report });

    console.log(markdown);
    console.log(`Written to ${out}`);
}
