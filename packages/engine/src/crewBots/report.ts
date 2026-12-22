import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { getUnderstanding, type Understanding } from './candidates';
import type { BlockedReason, CardTally, RunResult } from './types';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';

/** A card has to be drawn this often without once being playable to be flagged. */
const minDrawsToFlag = 3;

export interface EncounterSummary {
    encounter: string;
    runs: number;
    outcomes: Partial<Record<RunResult['outcome'], number>>;
    /** Means over the runs that didn't crash, as those stopped short. Null if they all did. */
    score: number | null;
    seconds: number | null;
    hullTaken: number | null;
    shieldTaken: number | null;
    systemDamageTaken: number | null;
    damageDealt: number | null;
}

export interface CardSummary extends CardTally {
    card: CardType;
    understanding: Understanding;
}

export interface Report {
    encounters: EncounterSummary[];
    cards: CardSummary[];
    /** Cards from the crew's decks that were played less than half the times they were drawn, mostly for want of the bots seeing any good in it. */
    noUseSeen: CardType[];
    /** Cards drawn but never once playable. */
    neverPlayable: CardType[];
    /** Every problem seen, with how often, and the first run it was seen in, to replay it. */
    problems: { problem: string; count: number; runs: number; example: string }[];
    prompts: { encounter: string; question: string; answer: string | null; times: number }[];
}

const encounterName = (result: RunResult) => (result.elite ? `${result.encounterId}:elite` : result.encounterId);

const mean = (values: number[]) => (values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : null);

/** Warping away comes after the encounter, so its card, dealt as a run ends, says nothing. */
const ignoredCards: readonly CardType[] = ['warpAway'];

export function summarise(results: readonly RunResult[]): Report {
    const encounters = [...new Set(results.map(encounterName))].map((encounter): EncounterSummary => {
        const runs = results.filter(result => encounterName(result) === encounter);
        const outcomes: EncounterSummary['outcomes'] = {};
        for (const { outcome } of runs) {
            outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
        }

        const finished = runs.filter(run => run.outcome !== 'crash');
        return {
            encounter,
            runs: runs.length,
            outcomes,
            score: mean(finished.map(run => run.score)),
            seconds: mean(finished.map(run => run.seconds)),
            hullTaken: mean(finished.map(run => run.hullTaken)),
            shieldTaken: mean(finished.map(run => run.shieldTaken)),
            systemDamageTaken: mean(finished.map(run => run.systemDamageTaken)),
            damageDealt: mean(finished.map(run => run.damageDealt)),
        };
    });

    const cards = new Map<CardType, CardSummary>();
    const problems = new Map<string, Report['problems'][number]>();
    const prompts = new Map<string, Report['prompts'][number]>();

    for (const result of results) {
        for (const [type, tally] of Object.entries(result.cards) as [CardType, CardTally][]) {
            if (ignoredCards.includes(type)) {
                continue;
            }

            const total = cards.get(type);
            if (!total) {
                cards.set(type, { ...tally, blockedSeconds: { ...tally.blockedSeconds }, card: type, understanding: getUnderstanding(type) });
                continue;
            }

            for (const key of ['drawn', 'played', 'spent', 'discarded', 'taken', 'held', 'neverPlayable', 'refusals', 'shots', 'playableSeconds'] as const) {
                total[key] += tally[key];
            }
            for (const [reason, seconds] of Object.entries(tally.blockedSeconds) as [BlockedReason, number][]) {
                total.blockedSeconds[reason] = (total.blockedSeconds[reason] ?? 0) + seconds;
            }
        }

        for (const [problem, count] of Object.entries(result.problems)) {
            const entry = problems.get(problem) ?? { problem, count: 0, runs: 0, example: `${encounterName(result)} --seed ${result.seed}` };
            entry.count += count;
            entry.runs++;
            problems.set(problem, entry);
        }

        for (const { question, answer } of result.prompts) {
            const key = JSON.stringify([encounterName(result), question, answer]);
            const entry = prompts.get(key) ?? { encounter: encounterName(result), question, answer, times: 0 };
            entry.times++;
            prompts.set(key, entry);
        }
    }

    const sorted = [...cards.values()].sort((a, b) =>
        crewRoleNames.indexOf(a.role) - crewRoleNames.indexOf(b.role) || a.card.localeCompare(b.card));

    return {
        encounters,
        cards: sorted,
        noUseSeen: sorted.filter(card => (card.blockedSeconds.pointless ?? 0) > card.playableSeconds && card.played * 2 < card.drawn).map(card => card.card),
        neverPlayable: sorted.filter(card => card.drawn >= minDrawsToFlag && card.neverPlayable === card.drawn && card.played === 0).map(card => card.card),
        problems: [...problems.values()].sort((a, b) => b.count - a.count),
        prompts: [...prompts.values()],
    };
}

const table = (headings: string[], rows: (string | number)[][]) => [
    `| ${headings.join(' | ')} |`,
    `|${headings.map(() => '---').join('|')}|`,
    ...rows.map(row => `| ${row.join(' | ')} |`),
].join('\n');

/**
 * The range that an encounter's true success rate is 95% likely to be in, having seen this many successes (a Wilson score interval).
 * With only a few runs it's very wide, which is the point of showing it.
 */
export function getSuccessRange(successes: number, runs: number): [low: number, high: number] {
    const z = 1.96;
    const rate = successes / runs;
    const middle = rate + z * z / (2 * runs);
    const spread = z * Math.sqrt(rate * (1 - rate) / runs + z * z / (4 * runs * runs));
    const scale = 1 + z * z / runs;
    return [Math.max(0, (middle - spread) / scale), Math.min(1, (middle + spread) / scale)];
}

function formatSuccessRange({ outcomes, runs }: EncounterSummary) {
    const finished = runs - (outcomes.crash ?? 0);
    if (finished === 0) {
        return '–';
    }

    const [low, high] = getSuccessRange(outcomes.success ?? 0, finished);
    return `${round(low * 100)}–${round(high * 100)}%`;
}

const round = (value: number) => Math.round(value);

const format = (value: number | null, digits = 0) => value?.toFixed(digits) ?? '–';

function mostBlocked({ blockedSeconds }: CardTally) {
    const total = Object.values(blockedSeconds).reduce((sum, seconds) => sum + seconds, 0);
    const [reason, seconds] = Object.entries(blockedSeconds).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    return total >= 1 ? `${reason} ${round(seconds)}s of ${round(total)}s` : '';
}

export function formatReport(report: Report, heading: string): string {
    // What science makes in the deflector is only ever fired, so has nothing to say about being drawn and held.
    const held = report.cards.filter(card => card.drawn > 0);
    const fired = report.cards.filter(card => card.drawn === 0 && card.shots > 0).sort((a, b) => b.shots - a.shots);
    const list = (cards: CardType[]) => cards.join(', ') || 'none';

    return [
        '# Crew bot report',
        heading,
        '## Encounters',
        table(
            ['Encounter', 'Runs', 'Success', 'Likely rate', 'Score', 'Failure', 'Lost', 'Timeout', 'Crash', 'Seconds', 'Hull taken', 'Shields taken', 'System cards damaged', 'Damage hostiles took'],
            report.encounters.map(e => [
                e.encounter, e.runs, e.outcomes.success ?? 0, formatSuccessRange(e), format(e.score, 2), e.outcomes.failure ?? 0, e.outcomes.lost ?? 0, e.outcomes.timeout ?? 0, e.outcomes.crash ?? 0,
                format(e.seconds), format(e.hullTaken), format(e.shieldTaken), format(e.systemDamageTaken, 1), format(e.damageDealt),
            ])
        ),
        '"Likely rate" is the range that the true success rate is 95% likely to be in, going by this many runs. "Score" is the mean of how well they went, counting anything but a success as 0: some encounters call it a success to save one shuttle of six, and grade it. Runs that crashed count towards neither, nor the averages.',
        '## Cards',
        '"Never playable" counts copies that were never once playable while in hand. "Judged by" says how the bots decide to play it, so how far to trust its row: judged, aimed, rehearsed or never (see docs/crew-bots.md).',
        table(
            ['Card', 'Station', 'Judged by', 'Drawn', 'Played', 'Spent', 'Discarded', 'Taken', 'Held at end', 'Never playable', 'Refused', 'Shots', 'Mostly held because'],
            held.map(c => [c.card, c.role, c.understanding, c.drawn, c.played, c.spent, c.discarded, c.taken, c.held, c.neverPlayable, c.refusals, c.shots, mostBlocked(c)])
        ),
        '## Fired from the deflector',
        fired.length ? table(['Effect', 'Shots', 'Refused'], fired.map(c => [c.card, c.shots, c.refusals])) : 'Nothing.',
        '## Cards the bots can\'t use sensibly',
        'Don\'t read "the bots don\'t play it" as "the card is weak": nothing here says anything about what these are worth to people.',
        `- Seldom played, as they mostly saw no good in it: ${list(report.noUseSeen)}`,
        `- Never play, as it takes an agreement between the crew: ${list(report.cards.filter(card => card.understanding === 'never').map(card => card.card))}`,
        `- Drawn at least ${minDrawsToFlag} times and never once playable: ${list(report.neverPlayable)}`,
        '## Problems',
        report.problems.length
            ? table(['Problem', 'Times', 'Runs', 'First seen'], report.problems.map(p => [p.problem.replace(/\|/g, '/').replace(/\s+/g, ' '), p.count, p.runs, p.example]))
            : 'None.',
        '## Asked over comms',
        report.prompts.length
            ? table(['Encounter', 'Question', 'Answer', 'Times'], report.prompts.map(p => [p.encounter, p.question, p.answer ?? '(left to time out)', p.times]))
            : 'Nothing.',
        '',
    ].join('\n\n');
}
