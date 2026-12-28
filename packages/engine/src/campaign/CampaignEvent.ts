import type { Encounter } from '../encounters/Encounter';
import type { PlayerShip } from '../state/PlayerShip';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { GameOutcome } from 'common-data/features/sectors/types/GamePhase';
import type { SectorNodeInfo } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';

/** How an encounter was left: by every remaining ship warping away, by losing the last one, or by dev tools starting something else. */
export type EncounterExit = 'warpedAway' | 'lost' | 'abandoned';

/** A step in the game's flow, for anything that follows how a run goes (see `Campaign.happened`). */
export type CampaignEvent
    /** Or gone back to, by continuing a run that was partway through it. */
    = | { type: 'sectorEntered'; sectorNumber: number; name: string }
    /** The crew has reached the map. If they have salvage to settle, helm can't choose yet. */
        | { type: 'routesOffered'; nodes: readonly SectorNodeInfo[] }
        | { type: 'routeChosen'; node: SectorNodeInfo }
    /** Hands are dealt, but nothing has been spawned. Standalone if dev tools started it, rather than the crew's route. */
        | { type: 'encounterStarted'; encounter: Encounter; standalone: boolean }
    /** The objective is met or failed, and any antimatter has been awarded. Stations are decided on arrival. Losing the ship first means this never happens. */
        | { type: 'encounterDecided'; encounter: Encounter }
    /** Nothing has been cleaned up yet. */
        | { type: 'encounterLeft'; encounter: Encounter; exit: EncounterExit }
        | { type: 'ended'; outcome: GameOutcome };

/** Where cards offered to the crew come from. */
export type OfferKind = 'outfitting' | 'bundle' | 'salvage' | 'shop' | 'delivery';

export interface OfferedCard {
    /** Whose deck it's for. */
    role: CrewRoleName;
    type: CardType;
}

/** Cards that a crew can choose from (see `Economy.offered`). */
export interface CardOffer {
    ship: PlayerShip;
    kind: OfferKind;
    /** Who chooses, or null when the whole crew does. */
    chooser: CrewRoleName | null;
    /** Each thing that can be chosen: one card, or for a bundle, one for each crew member. */
    options: readonly (readonly OfferedCard[])[];
}

/** What a crew chose from an offer (see `Economy.taken`). */
export interface CardChoice extends Pick<CardOffer, 'ship' | 'kind' | 'chooser'> {
    /** Empty if they were all scrapped. */
    cards: readonly OfferedCard[];
}
