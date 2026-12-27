import { crewRoleNames, isCrewRoleName, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { shipSystems, type ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { getPlayerShipSetup } from '../campaign/playerShipSetup';
import { CardState } from '../state/CardState';
import { PlayerShip } from '../state/PlayerShip';
import type { CampaignProgress } from '../campaign/CampaignProgress';
import type { SalvageDue } from '../campaign/Economy';
import type { World } from '../state/World';
import type { CardTrait } from 'common-data/features/cards/types/CardTrait';
import type { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import type { CardType, UntargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { PlayerShipType } from 'common-data/features/ships/utils/playerShips';
import type { SystemSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';

/** Raise this when what's in a saved run changes, so that older ones can't be read as if they were new. Cards and encounters coming and going don't count, as those are checked for. */
export const savedRunVersion = 1;

export interface SavedCard {
    type: CardType;
    /** Traits that this card has on top of its type's, such as having been repaired. */
    traits?: Partial<Record<CardTrait, ExtraTraitType>>;
}

/**
 * All that a crew's ship keeps from one encounter to the next. Its hands are always empty then, and nothing's affecting it.
 * The cards that its crew has seen are left out, as the viewscreen remembers those itself.
 */
export interface SavedShip {
    type: PlayerShipType;
    antimatter: number;
    ordersPlaced: number;
    lastSalvageRecipient: CrewRoleName | null;
    /** What the engineer has left to repair with, which only playing cards onto it adds to. */
    repairCapacity: number;
    /** What it's due once it's on the map, if it's just won a fight. */
    salvageDue: SalvageDue | null;
    /** Every card in each system's deck, in order. */
    decks: Record<ShipSystem, SavedCard[]>;
    /** The card type that each crew member has a work order placed for, if they do. */
    pendingOrders: Partial<Record<CrewRoleName, CardType>>;
}

/** A single-crew run, as it was between encounters. */
export interface SavedRun {
    version: number;
    /** Which run this was, so that the log of the one that carries on from it can say so. */
    runId: string;
    /** Where the run's randomness had got to, so that carrying on offers the same cards as it would have, rather than another chance at better ones. */
    randomState: number;
    difficulty: GameDifficulty;
    runDifficulty: GameDifficulty;
    progress: CampaignProgress;
    ship: SavedShip;
}

export function saveShip(ship: PlayerShip, type: PlayerShipType, salvageDue: SalvageDue | null): SavedShip {
    const decks = Object.fromEntries(shipSystems.map(system => [system, [...ship.getSystem(system).deck].map(saveCard)])) as SavedShip['decks'];
    const pendingOrders: SavedShip['pendingOrders'] = {};
    for (const role of crewRoleNames) {
        const { pendingOrder } = ship.getCrewSystem(role);
        if (pendingOrder) {
            pendingOrders[role] = pendingOrder;
        }
    }

    const { antimatter, ordersPlaced, lastSalvageRecipient } = ship;
    const { repairCapacity } = ship.engineerState;
    return { type, antimatter, ordersPlaced, lastSalvageRecipient, repairCapacity, salvageDue, decks, pendingOrders };
}

function saveCard({ type, extraTraits }: CardState): SavedCard {
    return extraTraits.size > 0 ? { type, traits: Object.fromEntries(extraTraits.entries()) as SavedCard['traits'] } : { type };
}

/** Makes the ship that was saved. Any salvage it's due is for the campaign to be told of. */
export function restoreShip(world: World, saved: SavedShip, knownCardTypes: Iterable<CardType>): PlayerShip {
    const setup = getPlayerShipSetup(saved.type);
    const withDeck = <TSetup extends SystemSetupInfo>(system: ShipSystem, systemSetup: TSetup): TSetup => ({ ...systemSetup, cards: saved.decks[system].map(card => card.type) as UntargetedCardType[] });

    const ship = new PlayerShip(world, {
        ...setup,
        hull: withDeck('hull', setup.hull),
        reactor: withDeck('reactor', setup.reactor),
        helm: withDeck('helm', setup.helm),
        science: withDeck('science', setup.science),
        tactical: withDeck('tactical', setup.tactical),
        engineer: withDeck('engineer', setup.engineer),
    }, knownCardTypes);

    for (const name of shipSystems) {
        // A ship's decks start in the order that they're set up in.
        ship.getSystem(name).restoreExtraTraits(saved.decks[name].map(card => card.traits ?? {}));

        if (isCrewRoleName(name)) {
            ship.getCrewSystem(name).pendingOrder = saved.pendingOrders[name] ?? null;
        }
    }

    ship.antimatter = saved.antimatter;
    ship.ordersPlaced = saved.ordersPlaced;
    ship.lastSalvageRecipient = saved.lastSalvageRecipient;
    ship.engineerState.repairCapacity = Math.min(saved.repairCapacity, ship.engineerState.maxRepairCapacity);
    return ship;
}
