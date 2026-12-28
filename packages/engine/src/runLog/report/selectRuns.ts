import type { RunRecord } from './readRunLog';
import type { RunSource } from 'common-data/types/ServerConfig';

export interface NamedRun {
    /** The file it was read from. */
    name: string;
    run: RunRecord;
}

export interface RunFilter {
    sources: readonly RunSource[];
    /** Runs with this content, those with the same as the latest run, or all of them. */
    content: string | 'latest' | 'all';
}

export interface Selection {
    runs: NamedRun[];
    leftOut: { name: string; reason: string }[];
}

/** Picks the runs that can be added together, saying why any others can't. */
export function selectRuns(candidates: readonly NamedRun[], { sources, content }: RunFilter): Selection {
    const leftOut: Selection['leftOut'] = [];
    const seen = new Set<string>();

    const keepIf = (runs: readonly NamedRun[], getReason: (run: RunRecord) => string | null) => runs.filter(({ name, run }) => {
        const reason = getReason(run);
        if (reason !== null) {
            leftOut.push({ name, reason });
        }
        return reason === null;
    });

    const usable = keepIf([...candidates].sort((a, b) => a.run.started.at - b.run.started.at), (run) => {
        const { runId, source } = run.started;
        if (seen.has(runId)) {
            return 'a copy of another log';
        }
        seen.add(runId);

        if (!sources.includes(source)) {
            return `a ${source} run`;
        }
        return run.usedDevTools ? 'used dev tools' : null;
    });

    if (content === 'all') {
        return { runs: usable, leftOut };
    }

    const wanted = content === 'latest' ? usable.at(-1)?.run.started.contentHash : content;
    const runs = keepIf(usable, ({ started }) => (started.contentHash === wanted ? null : `has content ${started.contentHash}`));
    return { runs, leftOut };
}

/**
 * Puts together the logs of each run that was saved, quit and continued, so that it counts as the one run, ending as its last log does.
 * Continuing the same save twice leaves two logs that carry on from the same one, and both are part of it.
 */
export function joinContinuedRuns(runs: readonly NamedRun[]): NamedRun[][] {
    const byId = new Map(runs.map(named => [named.run.started.runId, named]));
    const joined = new Map<NamedRun, NamedRun[]>();

    for (const named of [...runs].sort((a, b) => a.run.started.at - b.run.started.at)) {
        let first = named;
        // Logs that each say they continue from the other must have been changed by hand, but shouldn't hang the report.
        const followed = new Set<NamedRun>();
        for (;;) {
            followed.add(first);
            const { runId, continuedFrom } = first.run.started;
            const previous = continuedFrom === undefined || continuedFrom === runId ? undefined : byId.get(continuedFrom);
            // If the log before this one was left out, this is as far back as it goes.
            if (!previous || followed.has(previous) || previous.run.started.at > first.run.started.at) {
                break;
            }
            first = previous;
        }
        joined.set(first, [...joined.get(first) ?? [], named]);
    }

    return [...joined.values()];
}

/** Anything about how the given runs differ that could make adding them together misleading. */
export function getCautions(runs: readonly NamedRun[]): string[] {
    const cautions: string[] = [];
    const distinct = (getValue: (run: RunRecord) => string | number) => [...new Set(runs.map(({ run }) => getValue(run)))];

    const checks: [what: string, values: (string | number)[]][] = [
        ['content, so cards and encounters may have changed between them', distinct(run => run.started.contentHash)],
        ['commits, so the rules may have changed between them', distinct(run => run.started.commit)],
        ['speeds, which is what difficulty changes', distinct(run => run.started.timeScale)],
        ['sources', distinct(run => run.started.source)],
    ];
    for (const [what, values] of checks) {
        if (values.length > 1) {
            cautions.push(`These runs have different ${what}: ${values.join(', ')}.`);
        }
    }

    const badLines = runs.reduce((total, { run }) => total + run.badLines, 0);
    if (badLines > 0) {
        cautions.push(`${badLines} line(s) in these logs couldn't be read, so there's something missing.`);
    }

    return cautions;
}
