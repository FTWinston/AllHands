import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { buildDecks } from 'src/crewBots/decks';
import { simulate } from 'src/crewBots/simulate';
import { describe, expect, it } from 'vitest';
import { createMemoryRunLog, type RunLogEntry } from '../RunLog';
import { readRunLog } from './readRunLog';
import { formatRunReport, formatRuns, summariseRuns } from './runReport';
import { getCautions, joinContinuedRuns, selectRuns } from './selectRuns';
import type { RunEvent, ShipCondition } from '../runEvents';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';

const [cardA, cardB, cardC] = playerShipSetup.helm.cards;

type EventOf<T extends RunEvent['type']> = Extract<RunEvent, { type: T }>;

const started = (overrides: Partial<EventOf<'runStarted'>> = {}): RunEvent => ({
    type: 'runStarted', version: 1, runId: 'a', source: 'test', seed: 1, commit: 'c1', contentHash: 'h1', devTools: false, timeScale: 1, ships: [], ...overrides,
});

const condition = (hull: number, helm: number, antimatter = 0): ShipCondition => {
    const health = { hull, reactor: 10, helm, tactical: 8, science: 8, engineer: 8 };
    return { ship: 1, antimatter, shield: 50, maxShield: 100, health, maxHealth: health };
};

const place = { sector: 1, encounterId: 'skirmish', kind: 'combat', elite: false } as const;
const fightStarted = (overrides: Partial<EventOf<'encounterStarted'>> = {}): RunEvent => ({
    type: 'encounterStarted', ...place, standalone: false, ships: [{ ...condition(12, 8), decks: { helm: [], tactical: [], science: [], engineer: [] } }], ...overrides,
});
const decided = (overrides: Partial<EventOf<'encounterDecided'>> = {}): RunEvent => ({
    type: 'encounterDecided', ...place, outcome: 'success', score: 1, gameMs: 60_000, realMs: 60_000, ships: [condition(10, 5, 20)],
    stations: [{ ship: 1, role: 'helm', emptyHandMs: 6000, nothingReadyMs: 15_000, fullHandMs: 0 }], ...overrides,
});
const left: RunEvent = { type: 'encounterLeft', ...place, exit: 'warpedAway', gameMs: 1, realMs: 1, ships: [] };
const handCard = (overrides: Partial<EventOf<'handCard'>> = {}): RunEvent => ({
    type: 'handCard', ship: 1, role: 'helm', card: cardA, cardId: 1, drawn: true, fate: 'played', heldMs: 1000, damagedMs: 0, unaffordableMs: 0, ...overrides,
});
const command = (overrides: Partial<EventOf<'command'>> = {}): RunEvent => ({ type: 'command', ship: 1, role: 'helm', command: 'playCard', card: cardA, from: 'hand', accepted: true, ...overrides });
const offered = (offerId: number, overrides: Partial<EventOf<'offered'>> = {}): RunEvent => ({
    type: 'offered', ship: 1, offerId, kind: 'outfitting', chooser: 'helm', options: [cardA, cardB, cardC].map(type => [{ role: 'helm', type }]), antimatter: 0, ...overrides,
});
const taken = (offerId: number, cards = [cardA], overrides: Partial<EventOf<'taken'>> = {}): RunEvent => ({
    type: 'taken', ship: 1, offerId, kind: 'outfitting', chooser: 'helm', cards: cards.map(type => ({ role: 'helm' as CrewRoleName, type })), antimatter: 0, ...overrides,
});

const toText = (entries: readonly (RunEvent | RunLogEntry)[]) => entries.map((entry, index) => `${JSON.stringify({ at: index * 1000, t: index, ...entry })}\n`).join('');
const read = (...events: RunEvent[]) => readRunLog(toText([started(), ...events]));
const summarise = (...events: RunEvent[]) => summariseRuns([read(...events)]);

describe('readRunLog', () => {
    it('says how the log ends', () => {
        expect(read({ type: 'closed' }).end).toBe('closed');
        expect(read({ type: 'runEnded', outcome: 'victory' }, { type: 'closed' }).end).toBe('victory');
        expect(read({ type: 'recordingFailed', error: 'oh no' }).end).toBe('recordingFailed');
        expect(read(fightStarted()).end).toBe('cutShort');
    });

    it('reads a log up to where the app was killed, even midway through a line', () => {
        const run = readRunLog(`${toText([started(), fightStarted(), handCard()])}{"type":"hand`);
        expect(run).toMatchObject({ end: 'cutShort', badLines: 0 });
        expect(run.fights).toMatchObject([{ decided: null, handCards: [{ card: cardA }] }]);
    });

    it('counts lines that make no sense, and reads the rest', () => {
        const text = `${toText([started()])}rubbish\n${toText([fightStarted()])}`;
        expect(readRunLog(text)).toMatchObject({ badLines: 1, fights: [{ encounterId: 'skirmish' }] });
    });

    it('refuses what is not a log, or is one from another version', () => {
        expect(() => readRunLog('')).toThrow('doesn\'t start');
        expect(() => readRunLog('hello\n')).toThrow('doesn\'t start');
        expect(() => readRunLog(toText([started({ version: 2 })]))).toThrow('version 2');
    });

    it('counts crew members dropping out, but not all leaving as the game closes', () => {
        const emptied: RunEvent = { type: 'stationEmptied', ship: 1, role: 'helm' };
        expect(read(emptied, emptied, { type: 'closed' }).dropOuts).toBe(0);
        expect(read(emptied, { type: 'stationFilled', ship: 1, role: 'helm' }, emptied, command({ role: 'science' }), emptied, { type: 'closed' }).dropOuts).toBe(2);
    });
});

describe('the run log report', () => {
    it('sums up each encounter, keeping its elite form apart', () => {
        const { encounters } = summarise(
            fightStarted(), decided(),
            fightStarted(), decided({ outcome: 'lost', score: 0, gameMs: 30_000, ships: [condition(0, 8)] }),
            fightStarted({ elite: true }), decided({ elite: true })
        );

        expect(encounters).toMatchObject([
            { encounter: 'skirmish', fights: 2, success: 1, lost: 1, score: 0.5, seconds: 45, hullLost: 7, systemCardsDamaged: 1.5, shieldsLeft: 0.5, antimatterGained: 10 },
            { encounter: 'skirmish:elite', fights: 1 },
        ]);
    });

    it('leaves out a fight from before the first sector, but not the rest of the run', () => {
        const report = summarise(
            fightStarted({ sector: 0 }), handCard({ card: cardB }), command({ card: cardB }), decided({ sector: 0 }), left,
            { type: 'sectorEntered', sector: 1, name: 'First' },
            fightStarted(), handCard(), command(), decided()
        );

        expect(report.encounters).toMatchObject([{ encounter: 'skirmish', fights: 1 }]);
        expect(report.cards.map(({ card }) => card)).toEqual([cardA]);
        expect(report.stations[0]).toMatchObject({ role: 'helm', fightMs: 60_000 });
    });

    it('counts fights that were never settled apart from everything else', () => {
        const report = summarise(
            fightStarted(), handCard(), command({ accepted: false }), decided({ outcome: 'abandoned' }),
            fightStarted(), handCard()
        );

        expect(report.encounters).toMatchObject([{ fights: 0, unfinished: 2, seconds: null }]);
        expect(report.cards).toEqual([]);
        expect(report.stations[0]).toMatchObject({ role: 'helm', fightMs: 0, refusals: 0 });
        expect(formatRunReport(report, '')).not.toMatch(/NaN|null|undefined/);
    });

    it('counts what became of each card, and how long it was held', () => {
        const { cards } = summarise(
            fightStarted(),
            handCard({ heldMs: 1000 }),
            handCard({ heldMs: 3000, fate: 'discarded', damagedMs: 500 }),
            handCard({ heldMs: 9000, fate: 'held', unaffordableMs: 700 }),
            handCard({ heldMs: 0, fate: 'lost', drawn: false }),
            decided()
        );

        expect(cards).toEqual([{
            card: cardA, role: 'helm', drawn: 3, played: 1, spent: 0, discarded: 1, taken: 1, held: 1, refusals: 0, shots: 0, used: 2, usedAfterMs: 4000, heldMs: 13_000, damagedMs: 500, unaffordableMs: 700,
        }]);
    });

    it('counts shots and refusals only during a fight, until it is decided', () => {
        const report = summarise(
            command({ accepted: false }),
            fightStarted(), command({ from: 'slot' }), command({ from: 'slot', accepted: false }), command({ accepted: false }), command({ command: 'cancelManeuver' }),
            // The shot that won it is written just after.
            decided(), command({ from: 'slot', decisive: true }), command({ from: 'slot' }), command({ accepted: false }), left
        );

        expect(report.cards).toMatchObject([{ card: cardA, shots: 2, refusals: 2 }]);
        expect(report.stations[0]).toMatchObject({ role: 'helm', fightMs: 60_000, emptyHandMs: 6000, nothingReadyMs: 15_000, actions: 2, refusals: 2 });
    });

    it('compares how often a card is taken with chance', () => {
        const { offers } = summarise(offered(1), taken(1), offered(2), taken(2), offered(3), taken(3, [cardB]));

        const summary = Object.fromEntries(offers.map(offer => [offer.card, offer]));
        expect(summary[cardA]).toMatchObject({ kind: 'outfitting', offered: 3, taken: 2 });
        expect(summary[cardA].byChance).toBeCloseTo(1);
        expect(summary[cardC]).toMatchObject({ offered: 3, taken: 0 });
    });

    it('counts scrapped salvage as turned down, but not an offer that the log ends during', () => {
        const { offers } = summarise(offered(1, { kind: 'salvage' }), taken(1, [], { kind: 'salvage' }), offered(2));
        expect(offers).toHaveLength(3);
        expect(offers.every(offer => offer.kind === 'salvage' && offer.offered === 1 && offer.taken === 0)).toBe(true);
    });

    it('takes a shop\'s cards as turned down once the crew leaves, unless they cost too much', () => {
        const twoOfOne = [cardA, cardA, cardB].map(type => [{ role: 'helm' as const, type }]);
        const shop = (antimatter: number) => offered(1, { kind: 'shop', antimatter, options: twoOfOne });
        const buy = taken(1, [cardA], { kind: 'shop' });

        expect(summarise(shop(1000), buy).offers).toEqual([]);
        const rich = summarise(shop(1000), buy, left).offers;
        expect(rich.find(offer => offer.card === cardA)).toMatchObject({ offered: 2, taken: 1, tooDear: 0, byChance: null });
        expect(rich.find(offer => offer.card === cardB)).toMatchObject({ offered: 1, taken: 0, tooDear: 0 });

        // They sold something to afford it.
        const poor = summarise(shop(0), buy, left).offers;
        expect(poor.find(offer => offer.card === cardA)).toMatchObject({ offered: 1, taken: 1, tooDear: 1 });
        expect(poor.find(offer => offer.card === cardB)).toMatchObject({ offered: 0, taken: 0, tooDear: 1 });
    });

    it('says which routes were taken, where there was a choice, and which cards were parted with', () => {
        const [first, second] = ['1', '2'].map(nodeId => ({ nodeId, kind: 'combat', encounterId: 'skirmish', elite: nodeId === '2' } as const));
        const report = summarise(
            { type: 'routesOffered', routes: [first, second], ships: [] }, { type: 'routeChosen', route: second },
            { type: 'routesOffered', routes: [first], ships: [] }, { type: 'routeChosen', route: first },
            command({ command: 'sellDeckCard', from: 'deck' }), command({ command: 'sellDeckCard', from: 'deck', accepted: false }), command({ command: 'placeOrder', from: 'deck' })
        );

        expect(report.routes).toEqual([{ route: 'combat', offered: 1, taken: 0, byChance: 0.5 }, { route: 'combat:elite', offered: 1, taken: 1, byChance: 0.5 }]);
        expect(report.parted).toEqual([{ card: cardA, role: 'helm', sold: 1, ordered: 1 }]);
    });

    // This plays whole fights, so takes a few seconds, and longer on a busy computer.
    it('counts cards just as the crew bots\' own report does', { timeout: 60_000 }, () => {
        const log = createMemoryRunLog();
        const result = simulate({ encounterId: 'skirmish', elite: false, seed: 1, skill: 0.7, decks: buildDecks({}), answers: 'first', maxSeconds: 360, tryEverything: false, trace: false }, log);
        expect(result.outcome).not.toBe('timeout');

        const { cards, encounters } = summariseRuns([readRunLog(toText(log.entries))]);
        const countsOf = ({ drawn, played, spent, discarded, taken: lost, held, refusals, shots }: Omit<typeof cards[number], 'card'> | NonNullable<typeof result.cards[typeof cardA]>) =>
            ({ drawn, played, spent, discarded, lost, held, refusals, shots });

        expect(encounters).toMatchObject([{ encounter: 'skirmish', fights: 1, [result.outcome]: 1 }]);
        // They notice that it's over a tick apart.
        expect(encounters[0].seconds).toBeCloseTo(result.seconds, 0);
        expect(Object.fromEntries(cards.map(card => [card.card, countsOf(card)]))).toEqual(
            Object.fromEntries(Object.entries(result.cards).filter(([card]) => card !== 'warpAway').map(([card, tally]) => [card, countsOf(tally)]))
        );
        expect(cards.some(card => card.shots > 0)).toBe(true);
    });
});

describe('selectRuns', () => {
    const named = (name: string, overrides: Partial<EventOf<'runStarted'>>, at: number, ...events: RunEvent[]) =>
        ({ name, run: readRunLog(toText([{ ...started({ runId: name, ...overrides }), at, t: 0 } as RunLogEntry, ...events])) });
    const filter = { sources: ['test', 'real'], content: 'latest' } as const;

    it('keeps to runs that can be added together, and says why the others can\'t', () => {
        const runs = [
            named('new', {}, 30),
            named('old', { contentHash: 'h0' }, 10),
            named('dev', { source: 'dev', contentHash: 'h2' }, 40),
            named('cheat', { contentHash: 'h2' }, 50, { type: 'devCommand', command: 'win' }),
            named('range', { contentHash: 'h2' }, 60, fightStarted({ standalone: true })),
            named('copy', { runId: 'new' }, 30),
            named('real', { source: 'real' }, 20),
        ];

        const { runs: kept, leftOut } = selectRuns(runs, filter);
        expect(kept.map(({ name }) => name)).toEqual(['real', 'new']);
        expect(Object.fromEntries(leftOut.map(({ name, reason }) => [name, reason]))).toEqual({
            old: 'has content h0', dev: 'a dev run', cheat: 'used dev tools', range: 'used dev tools', copy: 'a copy of another log',
        });

        expect(selectRuns(runs, { ...filter, content: 'h0' }).runs.map(({ name }) => name)).toEqual(['old']);
        expect(selectRuns(runs, { ...filter, content: 'all' }).runs.map(({ name }) => name)).toEqual(['old', 'real', 'new']);
    });

    it('counts a run that was saved and continued as one, even if a save was continued twice', () => {
        const parts = [named('a', {}, 1), named('b', { continuedFrom: 'a' }, 2), named('other', {}, 3), named('c', { continuedFrom: 'a' }, 4), named('d', { continuedFrom: 'c' }, 5), named('e', { continuedFrom: 'left out' }, 6)];
        expect(joinContinuedRuns(parts).map(run => run.map(({ name }) => name))).toEqual([['a', 'b', 'c', 'd'], ['other'], ['e']]);
        expect(formatRuns(parts)).toContain('| a, then b, then c, then d | test |');
    });

    it('copes with logs that each say they were continued from the other', () => {
        const parts = [named('a', { continuedFrom: 'b' }, 1), named('b', { continuedFrom: 'a' }, 1)];
        expect(joinContinuedRuns(parts).flat()).toHaveLength(2);
    });

    it('warns of differences between the runs that it keeps', () => {
        const same = [named('a', {}, 1), named('b', {}, 2)];
        expect(getCautions(same)).toEqual([]);
        expect(formatRuns(same)).toContain('| a | test | c1 | h1 | 1 | cutShort |');

        const cautions = getCautions([...same, named('c', { commit: 'c2', timeScale: 0.8 }, 3)]);
        expect(cautions).toHaveLength(2);
        expect(cautions[0]).toContain('c1, c2');
        expect(cautions[1]).toContain('1, 0.8');
    });
});
