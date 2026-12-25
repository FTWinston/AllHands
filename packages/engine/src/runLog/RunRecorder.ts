import { isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { shipSystems, type ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { getPlayerShips } from 'src/utils/shipQueries';
import { buildCommit, contentHash } from '../buildInfo';
import { DEV_TOOLS_ENABLED } from '../devTools';
import { HandTracker } from './HandTracker';
import { runLogVersion, type CardPlace, type CardUse, type Decks, type EncounterRecord, type RouteRecord, type RunEvent, type RunInfo, type ShipCondition, type ShipNumber } from './runEvents';
import type { RunLog } from './RunLog';
import type { Campaign } from '../campaign/Campaign';
import type { CampaignEvent, CardChoice, CardOffer, OfferKind } from '../campaign/CampaignEvent';
import type { Encounter } from '../encounters/Encounter';
import type { GameState } from '../state/GameState';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { SectorNodeInfo } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { PlayerShip } from 'src/state/PlayerShip';

const listenerId = 'runLog';

/** Messages come from clients, so could be any size. Real ones are nowhere near this long. */
const maxMessageLength = 500;

interface RecordedShip {
    number: ShipNumber;
    ship: PlayerShip;
    hands: HandTracker;
}

interface RunningEncounter {
    encounter: Encounter;
    startedAt: { at: number; t: number };
    /** Whether its objective is settled. Hands are only followed until then. */
    decided: boolean;
}

/**
 * Writes down how a run goes, for tuning the game's balance: see docs/run-logs.md for what's in a log, and why.
 * It only listens and looks. If anything goes wrong here it stops recording, and the game carries on.
 *
 * Logs never say who is playing: no names, addresses, session ids or rejoin tokens go in them.
 */
export class RunRecorder {
    private readonly state: GameState;
    private readonly ships: RecordedShip[] = [];
    private readonly startTime: number;
    private timeScale: number;
    private current: RunningEncounter | null = null;
    private nextOfferId = 1;
    /** The last offer of each kind, by who it was made to. */
    private readonly offerIds = new Map<string, number>();
    private stopped = false;

    /** Create this before the campaign starts, but after the player ships are in place. */
    constructor(private readonly log: RunLog, private readonly campaign: Campaign, info: RunInfo) {
        this.state = campaign.state;
        this.startTime = this.state.currentTime;
        this.timeScale = this.state.timeScale;

        this.safely(() => {
            this.ships.push(...getPlayerShips(this.state).map((ship, index) => {
                const number = index + 1;
                return { number, ship, hands: new HandTracker(ship, record => this.write({ type: 'handCard', ship: number, ...record })) };
            }));

            this.write({
                type: 'runStarted',
                version: runLogVersion,
                ...info,
                commit: buildCommit,
                contentHash,
                devTools: DEV_TOOLS_ENABLED,
                timeScale: this.timeScale,
                ships: this.ships.map(({ number, ship }) => ({ ship: number, decks: getDecks(ship) })),
            });
        });

        this.state.ticked.addListener(listenerId, () => this.safely(() => this.ticked()));
        campaign.happened.addListener(listenerId, event => this.safely(() => this.campaignMoved(event)));
        campaign.economy.offered.addListener(listenerId, offer => this.safely(() => this.offered(offer)));
        campaign.economy.taken.addListener(listenerId, choice => this.safely(() => this.taken(choice)));
    }

    paused(): void {
        this.write({ type: 'paused' });
    }

    resumed(): void {
        this.write({ type: 'resumed' });
    }

    stationEmptied(ship: PlayerShip, role: CrewRoleName): void {
        this.write({ type: 'stationEmptied', ship: this.numberOf(ship), role });
    }

    stationFilled(ship: PlayerShip, role: CrewRoleName): void {
        this.write({ type: 'stationFilled', ship: this.numberOf(ship), role });
    }

    devCommandRun(command: string): void {
        this.write({ type: 'devCommand', command });
    }

    /**
     * Call just before a crew command is carried out, as the card it names may be gone afterwards. Its message must have been checked already.
     * Returns what to call with whether it was accepted.
     */
    commandSent(ship: PlayerShip, role: CrewRoleName, command: string, message: unknown): (accepted: boolean) => void {
        let finish = (_accepted: boolean) => {};

        this.safely(() => {
            const { cardId, targetType, targetId } = (message ?? {}) as { cardId?: number; targetType?: string; targetId?: string };
            const found = cardId === undefined ? null : findCard(ship, role, cardId);
            const undecided = this.current?.decided === false ? this.current : null;
            const hands = undecided ? this.ships.find(candidate => candidate.ship === ship)?.hands : undefined;

            if (command === 'playCard' && cardId !== undefined) {
                hands?.using(cardId, getCardUse(targetType, targetId));
            }

            finish = (accepted) => {
                if (!accepted && cardId !== undefined) {
                    hands?.using(cardId, null);
                }

                const hasMessage = message !== undefined && message !== null && JSON.stringify(message).length <= maxMessageLength;
                this.write({ type: 'command', ship: this.numberOf(ship), role, command, ...(hasMessage && { message }), ...found, accepted, ...(undecided?.decided && { decisive: true }) });
            };
        });

        return accepted => this.safely(() => finish(accepted));
    }

    /** The game is being closed. */
    close(): void {
        this.safely(() => this.decide('abandoned'));
        this.write({ type: 'closed' });
        this.stop();
        this.log.close();
    }

    private ticked(): void {
        if (this.state.timeScale !== this.timeScale) {
            this.timeScale = this.state.timeScale;
            this.write({ type: 'timeScaleChanged', timeScale: this.timeScale });
        }

        if (this.current && !this.current.decided) {
            for (const { hands } of this.ships) {
                hands.sample(this.state.currentTime);
            }
        }
    }

    private campaignMoved(event: CampaignEvent): void {
        switch (event.type) {
            case 'sectorEntered':
                this.write({ type: 'sectorEntered', sector: event.sectorNumber, name: event.name });
                break;
            case 'routesOffered':
                this.write({ type: 'routesOffered', routes: event.nodes.map(toRoute), ships: this.getConditions() });
                break;
            case 'routeChosen':
                this.write({ type: 'routeChosen', route: toRoute(event.node) });
                break;
            case 'encounterStarted':
                this.encounterStarted(event.encounter, event.standalone);
                break;
            case 'encounterDecided':
                this.decide(event.encounter.outcome!);
                break;
            case 'encounterLeft':
                if (event.exit !== 'warpedAway') {
                    this.decide(event.exit);
                }
                this.write({ type: 'encounterLeft', ...this.describe(event.encounter), exit: event.exit, ...this.getElapsed(), ships: this.getConditions() });
                this.current = null;
                break;
            case 'ended':
                this.write({ type: 'runEnded', outcome: event.outcome });
                break;
        }
    }

    private encounterStarted(encounter: Encounter, standalone: boolean): void {
        this.current = {
            encounter,
            startedAt: { at: Date.now(), t: this.state.currentTime },
            // There's nothing to settle at a station, and nobody has a hand.
            decided: isStationKind(encounter.node.kind),
        };

        this.write({
            type: 'encounterStarted',
            ...this.describe(encounter),
            standalone,
            ships: this.ships.map(({ number, ship }) => ({ ...getCondition(number, ship), decks: getDecks(ship) })),
        });

        if (!this.current.decided) {
            for (const { hands } of this.ships) {
                hands.start(this.state.currentTime);
            }
        }
    }

    /** The running encounter is settled, one way or another, if it wasn't already. */
    private decide(outcome: Extract<RunEvent, { type: 'encounterDecided' }>['outcome']): void {
        const { current } = this;
        if (!current || current.decided) {
            return;
        }

        current.decided = true;
        const stations = this.ships.flatMap(({ number, hands }) => hands.finish(this.state.currentTime).map(station => ({ ship: number, ...station })));

        this.write({
            type: 'encounterDecided',
            ...this.describe(current.encounter),
            outcome,
            // What the reward depends on, so nothing for anything but a success.
            score: outcome === 'success' ? current.encounter.score : 0,
            ...this.getElapsed(),
            ships: this.getConditions(),
            stations,
        });
    }

    private offered({ ship, kind, chooser, options }: CardOffer): void {
        const offerId = this.nextOfferId++;
        this.offerIds.set(this.getOfferKey(ship, kind, chooser), offerId);
        this.write({ type: 'offered', ship: this.numberOf(ship), offerId, kind, chooser, options, antimatter: ship.antimatter });
    }

    private taken({ ship, kind, chooser, cards }: CardChoice): void {
        const offerId = this.offerIds.get(this.getOfferKey(ship, kind, chooser)) ?? null;
        this.write({ type: 'taken', ship: this.numberOf(ship), offerId, kind, chooser, cards, antimatter: ship.antimatter });
    }

    private getOfferKey(ship: PlayerShip, kind: OfferKind, chooser: CrewRoleName | null): string {
        return `${this.numberOf(ship)}:${kind}:${chooser ?? ''}`;
    }

    private numberOf(ship: PlayerShip): ShipNumber {
        return this.ships.find(candidate => candidate.ship === ship)?.number ?? 0;
    }

    private describe({ node }: Encounter): EncounterRecord {
        return { sector: this.campaign.sectorNumber, encounterId: node.encounterId, kind: node.kind, elite: node.elite === true };
    }

    private getConditions(): ShipCondition[] {
        return this.ships.map(({ number, ship }) => getCondition(number, ship));
    }

    /** How long the running encounter has lasted. */
    private getElapsed(): { gameMs: number; realMs: number } {
        const { at, t } = this.current!.startedAt;
        return { gameMs: Math.round(this.state.currentTime - t), realMs: Date.now() - at };
    }

    private write(event: RunEvent): void {
        if (!this.stopped) {
            this.log.write({ ...event, at: Date.now(), t: Math.round(this.state.currentTime - this.startTime) });
        }
    }

    /** Nothing here is worth spoiling a game for. */
    private safely(action: () => void): void {
        if (this.stopped) {
            return;
        }

        try {
            action();
        } catch (error) {
            console.error('[run log] Recording failed, so the rest of this run isn\'t being logged:', error);
            this.write({ type: 'recordingFailed', error: String(error) });
            this.stop();
        }
    }

    private stop(): void {
        this.stopped = true;
        this.state.ticked.removeListener(listenerId);
        this.campaign.happened.removeListener(listenerId);
        this.campaign.economy.offered.removeListener(listenerId);
        this.campaign.economy.taken.removeListener(listenerId);
    }
}

function toRoute(node: SectorNodeInfo): RouteRecord {
    return { nodeId: node.id, kind: node.kind, encounterId: node.encounterId, elite: node.elite === true };
}

function getCondition(number: ShipNumber, ship: PlayerShip): ShipCondition {
    const bySystem = (get: (system: ShipSystem) => number) => Object.fromEntries(shipSystems.map(system => [system, get(system)])) as Record<ShipSystem, number>;

    return {
        ship: number,
        antimatter: ship.antimatter,
        shield: ship.hullState.shield,
        maxShield: ship.hullState.maxShield,
        health: bySystem(system => ship.getSystem(system).health),
        maxHealth: bySystem(system => ship.getSystem(system).maxHealth),
    };
}

/** Every card each crew member has, wherever it is, in alphabetical order so that the same deck always looks the same. Cards that only last for an encounter aren't in it. */
function getDecks(ship: PlayerShip): Decks {
    return Object.fromEntries(crewRoleNames.map((role) => {
        const { hand, deck } = ship.getCrewSystem(role);
        return [role, [...hand, ...deck].filter(card => !card.hasTrait('expendable')).map(card => card.type).sort()];
    })) as Decks;
}

/** What a `playCard` command does with a card from the hand. */
function getCardUse(targetType?: string, targetId?: string): CardUse {
    if (targetType === 'any') {
        return targetId === 'discard' ? 'discarded' : 'spent';
    }

    // The engineer spends cards on being able to repair, as tactical does on a weapon's charge.
    return targetType === 'system' && targetId === 'repair' ? 'spent' : 'played';
}

/** The type of the card that a crew member means, and where it is. */
function findCard(ship: PlayerShip, role: CrewRoleName, cardId: number): { card: CardType; from: CardPlace } | null {
    const system = ship.getCrewSystem(role);
    const slots = role === 'tactical'
        ? ship.tacticalState.slots.map(slot => slot.card)
        : role === 'science'
            ? [ship.scienceState.deflectorCard]
            : [];

    const places: [CardPlace, Iterable<{ id: number; type: CardType } | null>][] = [
        ['hand', system.hand],
        ['slot', slots],
        ['deck', system.deck],
        ['shop', system.shopCards],
        ['delivery', system.deliveryCards],
        ['offer', [...ship.salvage, ...ship.outfitPicks].map(offer => offer.card)],
    ];

    for (const [from, cards] of places) {
        const card = [...cards].find(candidate => candidate?.id === cardId);
        if (card) {
            return { card: card.type, from };
        }
    }

    return null;
}
