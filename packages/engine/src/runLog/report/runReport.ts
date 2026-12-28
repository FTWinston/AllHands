import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { getShopCardPrice } from 'common-data/features/ships/utils/antimatter';
import { compareCards, formatCardTable, formatDeflectorTable, ignoredCards, noFates, type CardFates } from 'src/reports/cardFates';
import { formatLikelyRange, formatNumber, formatPercent, table } from 'src/reports/markdown';
import { mean } from 'src/reports/statistics';
import { joinContinuedRuns, type NamedRun } from './selectRuns';
import type { Fight, Offer, RunRecord } from './readRunLog';
import type { OfferKind } from '../../campaign/CampaignEvent';
import type { ShipCondition } from '../runEvents';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';

export interface EncounterSummary {
    encounter: string;
    /** Those that were settled: a success, a failure, or the ship lost. Only these count towards the means, which are null if there are none. */
    fights: number;
    success: number;
    failure: number;
    lost: number;
    /** Those that weren't, as the game was closed or killed. */
    unfinished: number;
    score: number | null;
    seconds: number | null;
    /** How much worse off the ship was afterwards. Anything repaired meanwhile doesn't show. */
    hullLost: number | null;
    systemCardsDamaged: number | null;
    /** Out of 1. */
    shieldsLeft: number | null;
    antimatterGained: number | null;
}

export interface StationSummary {
    role: CrewRoleName;
    fightMs: number;
    emptyHandMs: number;
    nothingReadyMs: number;
    fullHandMs: number;
    /** Cards played, spent or discarded, and shots fired. */
    actions: number;
    refusals: number;
}

export interface CardSummary extends CardFates {
    card: CardType;
    /** Copies that their holder used, and how long they held them for first. */
    used: number;
    usedAfterMs: number;
    heldMs: number;
    damagedMs: number;
    unaffordableMs: number;
}

/** How often something is chosen. */
export interface ChoiceSummary {
    offered: number;
    taken: number;
    /** How many of these would have been taken by choosing at random. Null for a shop, where there's no saying how many cards a crew might buy. */
    byChance: number | null;
}

export interface OfferedCardSummary extends ChoiceSummary {
    kind: OfferKind;
    card: CardType;
    role: CrewRoleName;
    /** Copies in a shop that weren't bought, but cost more than the crew arrived with. They aren't counted as offered. */
    tooDear: number;
}

export interface RouteSummary extends ChoiceSummary {
    route: string;
}

export interface RunReport {
    encounters: EncounterSummary[];
    stations: StationSummary[];
    cards: CardSummary[];
    offers: OfferedCardSummary[];
    routes: RouteSummary[];
    parted: { card: CardType; role: CrewRoleName; sold: number; ordered: number }[];
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** The entry for a key, made if there isn't one yet. */
function getOrAdd<K, V>(map: Map<K, V>, key: K, create: () => V): V {
    let value = map.get(key);
    if (value === undefined) {
        value = create();
        map.set(key, value);
    }
    return value;
}

type SettledFight = Fight & { decided: NonNullable<Fight['decided']> };

/** Whether a fight ran its course, so that what became of each card in it is known, and says something. */
const isSettled = (fight: Fight): fight is SettledFight => fight.decided !== null && fight.decided.outcome !== 'abandoned';

const withElite = (name: string, elite: boolean) => (elite ? `${name}:elite` : name);

export function summariseRuns(runs: readonly RunRecord[]): RunReport {
    // One before the first sector is a tutorial, which says nothing about balance.
    const fights = runs.flatMap(run => run.fights).filter(fight => fight.sector > 0);
    const settled = fights.filter(isSettled);

    return {
        encounters: summariseEncounters(fights),
        stations: summariseStations(settled),
        cards: summariseCards(settled),
        offers: summariseOffers(runs.flatMap(run => run.offers)),
        routes: summariseRoutes(runs),
        parted: summariseParted(runs),
    };
}

function summariseEncounters(fights: readonly Fight[]): EncounterSummary[] {
    const getName = (fight: Fight) => withElite(fight.encounterId, fight.elite);

    return [...new Set(fights.map(getName))].sort().map((encounter) => {
        const all = fights.filter(fight => getName(fight) === encounter);
        const settled = all.filter(isSettled);
        const count = (outcome: SettledFight['decided']['outcome']) => settled.filter(fight => fight.decided.outcome === outcome).length;
        /** The mean of how much less there was of something afterwards, over all of a crew's ships. */
        const meanLoss = (measure: (ship: ShipCondition) => number) =>
            mean(settled.map(({ before, decided }) => sum(before.map(measure)) - sum(decided.ships.map(measure))));
        const antimatterLost = meanLoss(ship => ship.antimatter);

        return {
            encounter,
            fights: settled.length,
            success: count('success'),
            failure: count('failure'),
            lost: count('lost'),
            unfinished: all.length - settled.length,
            score: mean(settled.map(fight => fight.decided.score)),
            seconds: mean(settled.map(fight => fight.decided.gameMs / 1000)),
            hullLost: meanLoss(ship => ship.health.hull),
            systemCardsDamaged: meanLoss(ship => sum(shipSystems.filter(system => system !== 'hull').map(system => ship.health[system]))),
            shieldsLeft: mean(settled.flatMap(fight => fight.decided.ships).filter(ship => ship.maxShield > 0).map(ship => ship.shield / ship.maxShield)),
            antimatterGained: antimatterLost === null ? null : 0 - antimatterLost,
        };
    });
}

function summariseStations(fights: readonly SettledFight[]): StationSummary[] {
    return crewRoleNames.map((role) => {
        const summary: StationSummary = { role, fightMs: 0, emptyHandMs: 0, nothingReadyMs: 0, fullHandMs: 0, actions: 0, refusals: 0 };

        for (const { decided, commands } of fights) {
            for (const station of decided.stations.filter(candidate => candidate.role === role)) {
                summary.fightMs += decided.gameMs;
                summary.emptyHandMs += station.emptyHandMs;
                summary.nothingReadyMs += station.nothingReadyMs;
                summary.fullHandMs += station.fullHandMs;
            }

            const plays = commands.filter(command => command.role === role && command.command === 'playCard');
            summary.actions += plays.filter(play => play.accepted).length;
            summary.refusals += plays.filter(play => !play.accepted).length;
        }

        return summary;
    });
}

/** Whether a `playCard` command throws the card away. */
const isDiscard = (message: unknown) => (message as { targetId?: string } | undefined)?.targetId === 'discard';

const fateCounts = { played: 'played', spent: 'spent', discarded: 'discarded', lost: 'taken', held: 'held' } as const;

function summariseCards(fights: readonly SettledFight[]): CardSummary[] {
    const cards = new Map<CardType, CardSummary>();
    const getCard = (card: CardType, role: CrewRoleName) =>
        getOrAdd(cards, card, () => ({ card, ...noFates(role), used: 0, usedAfterMs: 0, heldMs: 0, damagedMs: 0, unaffordableMs: 0 }));

    for (const { handCards, commands } of fights) {
        for (const { card, role, drawn, fate, heldMs, damagedMs, unaffordableMs } of handCards) {
            const summary = getCard(card, role);
            summary.drawn += drawn ? 1 : 0;
            summary[fateCounts[fate]]++;
            summary.heldMs += heldMs;
            summary.damagedMs += damagedMs;
            summary.unaffordableMs += unaffordableMs;

            if (fate !== 'lost' && fate !== 'held') {
                summary.used++;
                summary.usedAfterMs += heldMs;
            }
        }

        for (const { command, card, role, from, accepted, message } of commands) {
            if (command !== 'playCard' || !card) {
                continue;
            }
            if (!accepted && !isDiscard(message)) {
                getCard(card, role).refusals++;
            } else if (accepted && from === 'slot') {
                getCard(card, role).shots++;
            }
        }
    }

    return [...cards.values()].filter(({ card }) => !ignoredCards.includes(card)).sort(compareCards);
}

/** Whether a card costs more than the crew arrived with, by today's prices. One that's since been removed has no price. */
function isTooDear(type: CardType, antimatter: number): boolean {
    try {
        return getShopCardPrice(type) > antimatter;
    } catch {
        return false;
    }
}

function summariseOffers(offers: readonly Offer[]): OfferedCardSummary[] {
    const cards = new Map<string, OfferedCardSummary>();

    for (const { kind, options, antimatter, taken } of offers) {
        const isShop = kind === 'shop';
        const unclaimed = taken.flat();

        for (const { role, type } of options.flat()) {
            const summary = getOrAdd(cards, `${kind} ${role} ${type}`, () => ({ kind, card: type, role, offered: 0, taken: 0, byChance: isShop ? null : 0, tooDear: 0 }));

            // The same card can be in an offer twice, so each one taken accounts for only one of them.
            const index = unclaimed.findIndex(card => card.role === role && card.type === type);
            const wasTaken = index !== -1;
            if (wasTaken) {
                unclaimed.splice(index, 1);
            } else if (isShop && isTooDear(type, antimatter)) {
                summary.tooDear++;
                continue;
            }

            summary.offered++;
            summary.taken += wasTaken ? 1 : 0;
            if (summary.byChance !== null) {
                summary.byChance += 1 / options.length;
            }
        }
    }

    const kinds: readonly OfferKind[] = ['outfitting', 'bundle', 'salvage', 'shop', 'delivery'];
    return [...cards.values()].sort((a, b) =>
        kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || crewRoleNames.indexOf(a.role) - crewRoleNames.indexOf(b.role) || a.card.localeCompare(b.card));
}

function summariseRoutes(runs: readonly RunRecord[]): RouteSummary[] {
    const summaries = new Map<string, RouteSummary>();

    for (const { routes, chosen } of runs.flatMap(run => run.routeChoices)) {
        // With only one way to go, there's nothing to choose.
        if (routes.length < 2) {
            continue;
        }

        for (const { nodeId, kind, elite } of routes) {
            const route = withElite(kind, elite);
            const summary = getOrAdd(summaries, route, () => ({ route, offered: 0, taken: 0, byChance: 0 }));
            summary.offered++;
            summary.taken += nodeId === chosen.nodeId ? 1 : 0;
            summary.byChance! += 1 / routes.length;
        }
    }

    return [...summaries.values()].sort((a, b) => a.route.localeCompare(b.route));
}

function summariseParted(runs: readonly RunRecord[]): RunReport['parted'] {
    const cards = new Map<string, RunReport['parted'][number]>();

    for (const key of ['sold', 'ordered'] as const) {
        for (const { role, card } of runs.flatMap(run => run[key])) {
            getOrAdd(cards, `${role} ${card}`, () => ({ card, role, sold: 0, ordered: 0 }))[key]++;
        }
    }

    return [...cards.values()].sort((a, b) => crewRoleNames.indexOf(a.role) - crewRoleNames.indexOf(b.role) || a.card.localeCompare(b.card));
}

const choiceHeadings = ['Offered', 'Taken', 'Rate', 'Likely rate', 'By chance'];

const formatChoice = ({ offered, taken, byChance }: ChoiceSummary) => [
    offered, taken, formatPercent(taken, offered), formatLikelyRange(taken, offered), byChance === null ? '' : formatPercent(byChance, offered),
];

const formatMinutes = (ms: number) => formatNumber(ms / 60_000, 1);

const orNothing = (rows: readonly unknown[], formatted: string) => (rows.length > 0 ? formatted : 'None.');

/** What each run was, for the top of the report. Each is a row, even if it was continued from a save, so has several logs. */
export function formatRuns(runs: readonly NamedRun[]): string {
    return table(
        ['Log', 'Source', 'Commit', 'Content', 'Speed', 'Ended', 'Sector', 'Fights', 'Real minutes', 'Dropped out'],
        joinContinuedRuns(runs).map((parts) => {
            const { run } = parts.at(-1)!;
            const total = (measure: (part: RunRecord) => number) => sum(parts.map(part => measure(part.run)));
            return [
                parts.map(({ name }) => name).join(', then '), run.started.source, run.started.commit, run.started.contentHash, run.started.timeScale, run.end, run.sector,
                total(part => part.fights.length), formatMinutes(total(part => part.realMs)), total(part => part.dropOuts),
            ];
        })
    );
}

export function formatRunReport(report: RunReport, heading: string): string {
    const { encounters, stations, cards, offers, routes, parted } = report;

    return [
        '# Run log report',
        heading,
        '## Encounters',
        orNothing(encounters, table(
            ['Encounter', 'Fights', 'Success', 'Likely rate', 'Score', 'Failure', 'Lost', 'Unfinished', 'Seconds', 'Hull lost', 'System cards damaged', 'Shields left', 'Antimatter gained'],
            encounters.map(e => [
                e.encounter, e.fights, e.success, formatLikelyRange(e.success, e.fights), formatNumber(e.score, 2), e.failure, e.lost, e.unfinished,
                formatNumber(e.seconds), formatNumber(e.hullLost, 1), formatNumber(e.systemCardsDamaged, 1), formatPercent(e.shieldsLeft ?? 0, e.shieldsLeft === null ? 0 : 1), formatNumber(e.antimatterGained),
            ])
        )),
        '"Likely rate" is the range that the true rate is 95% likely to be in, going by this many. It takes each to be separate, so if they\'re mostly one crew\'s, it\'s wider than this. "Unfinished" fights, which the game was closed or killed during, count towards nothing else here. "Score" is how well they went, counting anything but a success as 0. What the ship lost is the difference from start to end, so anything repaired along the way doesn\'t show.',
        '## Stations',
        table(
            ['Station', 'Minutes', 'Hand empty', 'Nothing ready', 'Hand full', 'Actions a minute', 'Refused a minute'],
            stations.map(s => [
                s.role, formatMinutes(s.fightMs), formatPercent(s.emptyHandMs, s.fightMs), formatPercent(s.nothingReadyMs, s.fightMs), formatPercent(s.fullHandMs, s.fightMs),
                formatNumber(s.fightMs > 0 ? s.actions / s.fightMs * 60_000 : null, 1), formatNumber(s.fightMs > 0 ? s.refusals / s.fightMs * 60_000 : null, 1),
            ])
        ),
        '"Nothing ready" is holding cards, but none that are undamaged and affordable. A card counts as ready even if there was nothing to play it on. An action is a card played, spent or discarded, or a shot. Times are game time.',
        '## Cards',
        'Counted as in the crew bots\' report, so that the two can be compared. "Used after" is how many seconds a card was held before being played, spent or discarded. "Damaged" and "Short of power" are how much of the time in hand it couldn\'t be played for.',
        orNothing(cards, formatCardTable(cards, {
            'Used after': c => formatNumber(c.used > 0 ? c.usedAfterMs / c.used / 1000 : null, 1),
            'Damaged': c => formatPercent(c.damagedMs, c.heldMs),
            'Short of power': c => formatPercent(c.unaffordableMs, c.heldMs),
        })),
        '## Fired from the deflector',
        formatDeflectorTable(cards),
        '## Cards offered',
        '"By chance" is how often it would have been taken by choosing at random. Compare the likely rate with that: a card is only popular or unpopular if the whole range is to one side of it. "Too dear" is copies in a shop that cost more than the crew arrived with, by today\'s prices, and that they didn\'t buy. Those aren\'t counted as offered.',
        orNothing(offers, table(
            ['From', 'Card', 'Station', ...choiceHeadings, 'Too dear'],
            offers.map(o => [o.kind, o.card, o.role, ...formatChoice(o), o.kind === 'shop' ? o.tooDear : ''])
        )),
        '## Cards sold, or used for a work order',
        orNothing(parted, table(['Card', 'Station', 'Sold', 'Ordered more like it'], parted.map(p => [p.card, p.role, p.sold, p.ordered]))),
        '## Routes',
        orNothing(routes, table(['Route', ...choiceHeadings], routes.map(r => [r.route, ...formatChoice(r)]))),
        '',
    ].join('\n\n');
}
