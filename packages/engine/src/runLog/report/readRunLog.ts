import { isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { runLogVersion, type EncounterRecord, type RouteRecord, type RunEvent, type ShipCondition } from '../runEvents';
import type { OfferedCard, OfferKind } from '../../campaign/CampaignEvent';
import type { RunLogEntry } from '../RunLog';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { GameOutcome } from 'common-data/features/sectors/types/GamePhase';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';

type EventOf<T extends RunEvent['type']> = Extract<RunLogEntry, { type: T }>;

/** An encounter that isn't a station, up to when it was decided. What happens between then and warping away isn't part of it. */
export interface Fight extends EncounterRecord {
    before: ShipCondition[];
    /** Null if the log stops before it was decided, as the app was killed, or recording failed. */
    decided: EventOf<'encounterDecided'> | null;
    handCards: EventOf<'handCard'>[];
    commands: EventOf<'command'>[];
}

/** Something the crew could choose from, once they had. */
export interface Offer {
    kind: OfferKind;
    options: readonly (readonly OfferedCard[])[];
    /** What the ship had to spend when it was offered. */
    antimatter: number;
    /** Each option taken. A shop can sell several, and none means that it was all turned down. */
    taken: (readonly OfferedCard[])[];
}

/** What a log has to say, sorted out. */
export interface RunRecord {
    started: EventOf<'runStarted'>;
    /** How the log ends. `closed` is the game being closed before the run was over, and `cutShort` is the app being killed. */
    end: GameOutcome | 'closed' | 'recordingFailed' | 'cutShort';
    /** The last sector reached. */
    sector: number;
    realMs: number;
    /** Times a crew member lost their connection and the others played on, so not as the game was closed. */
    dropOuts: number;
    usedDevTools: boolean;
    fights: Fight[];
    /** Only those that were settled. One that the log ends in the middle of doesn't mean that anything was turned down. */
    offers: Offer[];
    routeChoices: { routes: RouteRecord[]; chosen: RouteRecord }[];
    sold: { role: CrewRoleName; card: CardType }[];
    /** Cards that work orders asked for more like. */
    ordered: { role: CrewRoleName; card: CardType }[];
    /** Lines that couldn't be read, other than a last one that was still being written. */
    badLines: number;
}

/** Sorts out the text of a log. Throws an error saying why if it's not one that can be read. */
export function readRunLog(text: string): RunRecord {
    const { entries, badLines } = parse(text);
    const [started] = entries;
    if (started?.type !== 'runStarted') {
        throw new Error('it doesn\'t start as a run log does');
    }
    if (started.version !== runLogVersion) {
        throw new Error(`it's version ${started.version}, and this only reads version ${runLogVersion}`);
    }

    const run: RunRecord = {
        started, end: 'cutShort', sector: 0, realMs: 0, dropOuts: 0, usedDevTools: false, fights: [], offers: [], routeChoices: [], sold: [], ordered: [], badLines,
    };

    let fight: Fight | null = null;
    /** The last fight to have started, even if it's been decided. */
    let lastFight: Fight | null = null;
    let routes: RouteRecord[] = [];
    const openOffers = new Map<number, Offer>();
    /** Those since anyone last did anything. */
    let recentDropOuts = 0;

    const settle = (offerId: number) => {
        const offer = openOffers.get(offerId);
        if (offer) {
            run.offers.push(offer);
            openOffers.delete(offerId);
        }
    };

    for (const entry of entries) {
        switch (entry.type) {
            case 'sectorEntered':
                run.sector = entry.sector;
                break;
            case 'devCommand':
                run.usedDevTools = true;
                break;
            case 'stationEmptied':
                recentDropOuts++;
                break;
            case 'stationFilled':
                run.dropOuts += recentDropOuts;
                recentDropOuts = 0;
                break;
            case 'routesOffered':
                routes = entry.routes;
                break;
            case 'routeChosen':
                run.routeChoices.push({ routes, chosen: entry.route });
                break;
            case 'encounterStarted':
                run.usedDevTools ||= entry.standalone;
                fight = null;
                if (!isStationKind(entry.kind)) {
                    const { sector, encounterId, kind, elite } = entry;
                    fight = { sector, encounterId, kind, elite, before: entry.ships, decided: null, handCards: [], commands: [] };
                    lastFight = fight;
                    run.fights.push(fight);
                }
                break;
            case 'encounterDecided':
                if (fight) {
                    fight.decided = entry;
                    fight = null;
                }
                break;
            case 'encounterLeft':
                fight = null;
                // Whatever was left at a station was turned down.
                [...openOffers.keys()].forEach(settle);
                break;
            case 'handCard':
                fight?.handCards.push(entry);
                break;
            case 'offered':
                openOffers.set(entry.offerId, { kind: entry.kind, options: entry.options, antimatter: entry.antimatter, taken: [] });
                break;
            case 'taken':
                if (entry.offerId !== null) {
                    if (entry.cards.length > 0) {
                        openOffers.get(entry.offerId)?.taken.push(entry.cards);
                    }
                    if (entry.kind !== 'shop') {
                        settle(entry.offerId);
                    }
                }
                break;
            case 'command':
                run.dropOuts += recentDropOuts;
                recentDropOuts = 0;
                (entry.decisive ? lastFight : fight)?.commands.push(entry);
                if (entry.accepted && entry.card && entry.command === 'sellDeckCard') {
                    run.sold.push({ role: entry.role, card: entry.card });
                }
                if (entry.accepted && entry.card && entry.command === 'placeOrder') {
                    run.ordered.push({ role: entry.role, card: entry.card });
                }
                break;
            case 'runEnded':
                run.end = entry.outcome;
                break;
            case 'closed':
            case 'recordingFailed':
                if (run.end === 'cutShort') {
                    run.end = entry.type;
                }
                break;
        }
    }

    run.realMs = entries.at(-1)!.at - started.at;
    return run;
}

function parse(text: string): { entries: RunLogEntry[]; badLines: number } {
    const lines = text.split('\n');
    // Every line ends with a line break, so there's only something after the last one if the app was killed while writing it.
    lines.pop();

    const entries: RunLogEntry[] = [];
    let badLines = 0;
    for (const line of lines) {
        try {
            entries.push(JSON.parse(line) as RunLogEntry);
        } catch {
            badLines++;
        }
    }

    return { entries, badLines };
}
