import type { EncounterExit, OfferedCard, OfferKind } from '../campaign/CampaignEvent';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { GameOutcome } from 'common-data/features/sectors/types/GamePhase';
import type { EncounterOutcome } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { EncounterId, SectorNodeKind } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import type { RunSource } from 'common-data/types/ServerConfig';

/** Raise this when what's in a log changes in a way that whatever reads them has to know about. */
export const runLogVersion = 1;

/** What every run's log starts by saying. */
export interface RunInfo {
    runId: string;
    source: RunSource;
    /** Seeds all of the game's randomness, such as each sector's map. */
    seed: number;
    /** The `runId` of the log that this carries on from, if it's a saved run that was continued. */
    continuedFrom?: string;
}

/** A player ship, by its place in the list that the log starts with, counting from 1. Usually there's only the one. */
export type ShipNumber = number;

export type Decks = Record<CrewRoleName, CardType[]>;

/** How a player ship is doing. A system's max health is also its deck size. */
export interface ShipCondition {
    ship: ShipNumber;
    antimatter: number;
    shield: number;
    maxShield: number;
    health: Record<ShipSystem, number>;
    maxHealth: Record<ShipSystem, number>;
}

/** How a card in the hand was used up. Playing a weapon loads it: firing it is a command of its own. */
export type CardUse = 'played' | 'spent' | 'discarded';

/**
 * What became of a card in the hand. It was used, the game took it (`lost`), or it was still there when the encounter was decided (`held`).
 */
export type CardFate = CardUse | 'lost' | 'held';

/** One copy of a card's stay in a crew member's hand. Times are game time. */
export interface HandCardRecord {
    role: CrewRoleName;
    card: CardType;
    cardId: number;
    /** Whether it was drawn or dealt, rather than coming back to the hand after being used, as a primary card does. */
    drawn: boolean;
    fate: CardFate;
    heldMs: number;
    /** How much of that it couldn't be played for, being damaged (or otherwise unplayable) or costing more power than the system had. */
    damagedMs: number;
    unaffordableMs: number;
}

/** How long a crew member's hand left them short of something to do, or of space, before the encounter was decided. Times are game time. */
export interface StationRecord {
    ship: ShipNumber;
    role: CrewRoleName;
    emptyHandMs: number;
    /** Holding cards, but none that are undamaged and affordable. Those that are may still have nothing to be played on. */
    nothingReadyMs: number;
    fullHandMs: number;
}

/** Everything that's written to a run's log. Each is a line of its own, with the times in `RunLogTimes` added. See docs/run-logs.md. */
export type RunEvent
    = | RunInfo & { type: 'runStarted'; version: number; commit: string; contentHash: string; devTools: boolean; timeScale: number; ships: { ship: ShipNumber; decks: Decks }[] }
        | { type: 'timeScaleChanged'; timeScale: number }
        | { type: 'paused' | 'resumed' }
    /** A crew member lost their connection, or someone took their place. */
        | { type: 'stationEmptied' | 'stationFilled'; ship: ShipNumber; role: CrewRoleName }
        | { type: 'devCommand'; command: string }
        | { type: 'sectorEntered'; sector: number; name: string }
        | { type: 'routesOffered'; routes: RouteRecord[]; ships: ShipCondition[] }
        | { type: 'routeChosen'; route: RouteRecord }
        | EncounterRecord & { type: 'encounterStarted'; standalone: boolean; ships: (ShipCondition & { decks: Decks })[] }
    /** Every encounter that isn't a station has exactly one of these, unless the app was killed. */
        | EncounterRecord & {
            type: 'encounterDecided';
            /** `lost` is the last ship destroyed before the objective was settled, and `abandoned` the game closed, or dev tools moving on. */
            outcome: EncounterOutcome | 'lost' | 'abandoned';
            score: number;
            gameMs: number;
            realMs: number;
            ships: ShipCondition[];
            stations: StationRecord[];
        }
        | EncounterRecord & { type: 'encounterLeft'; exit: EncounterExit; gameMs: number; realMs: number; ships: ShipCondition[] }
        | HandCardRecord & { type: 'handCard'; ship: ShipNumber }
    /** `offerId` ties an offer to whatever is taken from it. */
        | { type: 'offered'; ship: ShipNumber; offerId: number; kind: OfferKind; chooser: CrewRoleName | null; options: readonly (readonly OfferedCard[])[]; antimatter: number }
        | { type: 'taken'; ship: ShipNumber; offerId: number | null; kind: OfferKind; chooser: CrewRoleName | null; cards: readonly OfferedCard[]; antimatter: number }
    /**
     * Something a crew member asked for, whether or not the game allowed it. `card` is the type of the card it names, and `from` where that was.
     * It's written once it's been carried out, so one that settles the encounter, such as the winning shot, comes after `encounterDecided`. `decisive` marks those.
     */
        | { type: 'command'; ship: ShipNumber; role: CrewRoleName; command: string; message?: unknown; card?: CardType; from?: CardPlace; accepted: boolean; decisive?: true }
        | { type: 'runEnded'; outcome: GameOutcome }
    /** The game was closed, whether or not it had ended. A log without this was cut short. */
        | { type: 'closed' }
    /** Recording went wrong, so there's nothing more in this log. The game carried on. */
        | { type: 'recordingFailed'; error: string };

export type CardPlace = 'hand' | 'deck' | 'slot' | 'shop' | 'delivery' | 'offer';

export interface RouteRecord {
    nodeId: string;
    kind: SectorNodeKind;
    encounterId: EncounterId;
    elite: boolean;
}

export interface EncounterRecord extends Omit<RouteRecord, 'nodeId'> {
    sector: number;
}

/** Added to each event as it's written. */
export interface RunLogTimes {
    /** Real time, in ms since 1970. */
    at: number;
    /** Game time since the run started, in ms, which stops while it's paused and is scaled by the time scale. */
    t: number;
}
