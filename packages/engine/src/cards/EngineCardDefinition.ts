import { ChoiceCardDefinition, ScanTargetCardDefinition, EnemyTargetCardDefinition, LocationTargetCardDefinition, NoTargetCardDefinition, ShipTargetCardDefinition, SystemTargetCardDefinition, WeaponSlotTargetCardDefinition, WeaponTargetCardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { WeaponTrait } from 'common-data/features/cards/types/CardTrait';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { CardState } from 'src/state/CardState';
import { GameObject } from 'src/state/GameObject';
import { Ship } from 'src/state/Ship';
import { EngineerSystemTile } from 'src/state/systems/engineer/EngineerSystemTile';
import { WeaponSlotState } from 'src/state/systems/tactical/WeaponSlotState';
import type { CardSynergy } from './CardSynergy';
import type { CardEvaluator } from 'src/ai/types';
import type { World } from 'src/state/World';

/**
 * This type just adds the optional `aiEvaluator` slot to each card functionality shape below.
 * The actual card entries — each pairing an `aiEvaluator` with the play functions it must mirror —
 * are co-located in getEngineCardDefinition.ts, so the two can't drift apart. Cards without one are
 * never played by the AI (see warnMissingEvaluator in src/ai/evaluators/index.ts).
 */
export type SharedEngineCardDefinition = {
    aiEvaluator?: CardEvaluator;
    /** What this card provides for, and wants from, other cards of its station, to match it with them for work orders (see cardSynergies.ts). */
    synergy?: CardSynergy;
    draw?: (world: World, ship: Ship, card: CardState) => void;
    damaged?: (world: World, ship: Ship, card: CardState) => void;
    repaired?: (world: World, ship: Ship, card: CardState) => void;
};

export type NoTargetCardFunctionality = SharedEngineCardDefinition & {
    play: (world: World, ship: Ship, parameters: CardParameters, card: CardState) => boolean;
};

export type ChoiceTargetCardFunctionality = SharedEngineCardDefinition;

export type WeaponSlotTargetCardFunctionality = SharedEngineCardDefinition & {
    load: (world: World, ship: Ship, slot: WeaponSlotState, parameters: CardParameters) => boolean;
    fire: (world: World, ship: Ship, target: GameObject, parameters: CardParameters, accuracy: number, weaponTraits: WeaponTrait[], targetSystem: ShipSystem | null) => boolean;
    /**
     * For a weapon that stays active once fired (one with a `drainPerSecond` parameter): checked on each tactical update while it's active on a target.
     * Returning false ends it, as if it had run out of charge.
     */
    holds?: (world: World, ship: Ship, target: GameObject) => boolean;
    /** For a weapon that stays active once fired: called once it stops being active, for whatever reason, to undo what firing it started. The target is null if it's gone. */
    release?: (world: World, ship: Ship, target: GameObject | null) => void;
};

export type WeaponTargetCardFunctionality = SharedEngineCardDefinition & {
    /** Play the card on a weapon, as its modifier. Left out of a card that can only be spent as charge (see `chargeOnly`). */
    prime?: (world: World, ship: Ship, slot: WeaponSlotState, parameters: CardParameters) => boolean;
    /** What the card does as it's spent on a weapon's charge meter, once its charge has been added, beyond adding it. */
    charged?: (world: World, ship: Ship, slot: WeaponSlotState, parameters: CardParameters) => void;
    /** For the AI, with a card that does more as it's spent as charge: whether that's worth doing on the given weapon. Taken to be, if left out. */
    worthSpendingOn?: (ship: Ship, slot: WeaponSlotState) => boolean;
};

export type EnemyTargetCardFunctionality = SharedEngineCardDefinition & {
    play: (world: World, ship: Ship, target: GameObject | null, targetSystem: ShipSystem | null, parameters: CardParameters) => boolean;
};

export type ScanTargetCardFunctionality = SharedEngineCardDefinition & {
    load: (world: World, ship: Ship, slotId: string, parameters: CardParameters) => boolean;
    revealSystem: (world: World, ship: Ship, target: Ship, targetSystem: ShipSystem, parameters: CardParameters) => boolean;
    findVulnerability: (world: World, ship: Ship, target: Ship, targetSystem: ShipSystem, parameters: CardParameters) => boolean;
};

export type SystemTargetCardFunctionality = SharedEngineCardDefinition & {
    play: (world: World, ship: Ship, system: EngineerSystemTile, parameters: CardParameters) => boolean;
};

export type LocationTargetCardFunctionality = SharedEngineCardDefinition & {
    play: (world: World, ship: Ship, cardInstance: CardState, cardDefinition: LocationTargetCardDefinition, location: Vector2D, parameters: CardParameters) => boolean;
};

/**
 * Played on another ship, which has already been checked to be one the card's `targetRelationship` allows (see `SystemState.playShipCard`).
 * That can be a sensor ghost, which looks like a ship to those it fools, so all the card can rely on is where the target is.
 */
export type ShipTargetCardFunctionality = SharedEngineCardDefinition & {
    play: (world: World, ship: Ship, target: GameObject, parameters: CardParameters, card: CardState) => boolean;
};

export type EngineCardFunctionality = NoTargetCardFunctionality
    | ChoiceTargetCardFunctionality
    | WeaponSlotTargetCardFunctionality
    | WeaponTargetCardFunctionality
    | SystemTargetCardFunctionality
    | EnemyTargetCardFunctionality
    | ScanTargetCardFunctionality
    | LocationTargetCardFunctionality
    | ShipTargetCardFunctionality;

export type EngineNoTargetCardDefinition = NoTargetCardFunctionality & NoTargetCardDefinition;

export type EngineChoiceTargetCardDefinition = ChoiceTargetCardFunctionality & ChoiceCardDefinition;

export type EngineWeaponSlotCardDefinition = WeaponSlotTargetCardFunctionality & WeaponSlotTargetCardDefinition;

export type EngineWeaponTargetCardDefinition = WeaponTargetCardFunctionality & WeaponTargetCardDefinition;

export type EngineEnemyTargetCardDefinition = EnemyTargetCardFunctionality & EnemyTargetCardDefinition;

export type EngineScanTargetCardDefinition = ScanTargetCardFunctionality & ScanTargetCardDefinition;

export type EngineSystemTargetCardDefinition = SystemTargetCardFunctionality & SystemTargetCardDefinition;

export type EngineLocationTargetCardDefinition = LocationTargetCardFunctionality & LocationTargetCardDefinition;

export type EngineShipTargetCardDefinition = ShipTargetCardFunctionality & ShipTargetCardDefinition;

export type EngineCardDefinition = EngineNoTargetCardDefinition
    | EngineChoiceTargetCardDefinition
    | EngineWeaponSlotCardDefinition
    | EngineWeaponTargetCardDefinition
    | EngineEnemyTargetCardDefinition
    | EngineScanTargetCardDefinition
    | EngineSystemTargetCardDefinition
    | EngineLocationTargetCardDefinition
    | EngineShipTargetCardDefinition;

export type EngineCardInstance = EngineCardDefinition & {
    id: number;
};
