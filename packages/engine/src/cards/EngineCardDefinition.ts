import { ChoiceCardDefinition, ScanTargetCardDefinition, EnemyTargetCardDefinition, LocationTargetCardDefinition, NoTargetCardDefinition, ShipTargetCardDefinition, SystemTargetCardDefinition, WeaponSlotTargetCardDefinition, WeaponTargetCardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { CardParameters, CardParametersBase } from 'common-data/features/cards/types/CardParameters';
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

/**
 * The only parameter that every card has. A function that several cards share is given just this, unless the type of functionality it's for
 * says what else it needs of them, e.g. `NoTargetCardFunctionality<{ cost: number; duration: number }>`: each of its cards then has to have those.
 */
type CostOnly = { cost: number };

export type NoTargetCardFunctionality<TParameters extends CardParametersBase = CostOnly> = SharedEngineCardDefinition & {
    play: (world: World, ship: Ship, parameters: TParameters, card: CardState) => boolean;
};

export type ChoiceTargetCardFunctionality = SharedEngineCardDefinition;

export type WeaponSlotTargetCardFunctionality<TParameters extends CardParametersBase = CostOnly> = SharedEngineCardDefinition & {
    load: (world: World, ship: Ship, slot: WeaponSlotState, parameters: TParameters) => boolean;
    fire: (world: World, ship: Ship, target: GameObject, parameters: TParameters, accuracy: number, weaponTraits: WeaponTrait[], targetSystem: ShipSystem | null) => boolean;
    /**
     * For a weapon that stays active once fired (one with a `drainPerSecond` parameter): checked on each tactical update while it's active on a target.
     * Returning false ends it, as if it had run out of charge.
     */
    holds?: (world: World, ship: Ship, target: GameObject) => boolean;
    /** For a weapon that stays active once fired: called once it stops being active, for whatever reason, to undo what firing it started. The target is null if it's gone. */
    release?: (world: World, ship: Ship, target: GameObject | null) => void;
};

export type WeaponTargetCardFunctionality<TParameters extends CardParametersBase = CostOnly> = SharedEngineCardDefinition & {
    /** Play the card on a weapon, as its modifier. */
    prime: (world: World, ship: Ship, slot: WeaponSlotState, parameters: TParameters) => boolean;
};

export type EnemyTargetCardFunctionality<TParameters extends CardParametersBase = CostOnly> = SharedEngineCardDefinition & {
    /** Whether playing it on a target now would reach that target, for the AI to check first. If this is left out, it always would. */
    reaches?: (world: World, ship: Ship, target: Ship) => boolean;
    play: (world: World, ship: Ship, target: GameObject | null, targetSystem: ShipSystem | null, parameters: TParameters) => boolean;
};

export type ScanTargetCardFunctionality<TParameters extends CardParametersBase = CostOnly> = SharedEngineCardDefinition & {
    load: (world: World, ship: Ship, slotId: string, parameters: TParameters) => boolean;
    revealSystem: (world: World, ship: Ship, target: Ship, targetSystem: ShipSystem, parameters: TParameters) => boolean;
    findVulnerability: (world: World, ship: Ship, target: Ship, targetSystem: ShipSystem, parameters: TParameters) => boolean;
};

export type SystemTargetCardFunctionality<TParameters extends CardParametersBase = CostOnly> = SharedEngineCardDefinition & {
    /** The chosen card is always given, and in the system's hand or deck, for a card that `choosesCard`, and never otherwise. It may no longer be one that can be chosen. */
    play: (world: World, ship: Ship, system: EngineerSystemTile, parameters: TParameters, chosenCard?: CardState) => boolean;
};

export type LocationTargetCardFunctionality<TParameters extends CardParametersBase = CostOnly> = SharedEngineCardDefinition & {
    play: (world: World, ship: Ship, cardInstance: CardState, cardDefinition: LocationTargetCardDefinition, location: Vector2D, parameters: TParameters) => boolean;
};

/**
 * Played on another ship, which has already been checked to be one the card's `targetRelationship` allows (see `SystemState.playShipCard`).
 * That can be a sensor ghost, which looks like a ship to those it fools, so all the card can rely on is where the target is.
 */
export type ShipTargetCardFunctionality<TParameters extends CardParametersBase = CostOnly> = SharedEngineCardDefinition & {
    play: (world: World, ship: Ship, target: GameObject, parameters: TParameters, card: CardState) => boolean;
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

// Once it has been looked up by its type, a card could be any of its kind, so its parameters are whatever that card has.
export type EngineNoTargetCardDefinition = NoTargetCardFunctionality<CardParameters> & NoTargetCardDefinition;

export type EngineChoiceTargetCardDefinition = ChoiceTargetCardFunctionality & ChoiceCardDefinition;

export type EngineWeaponSlotCardDefinition = WeaponSlotTargetCardFunctionality<CardParameters> & WeaponSlotTargetCardDefinition;

export type EngineWeaponTargetCardDefinition = WeaponTargetCardFunctionality<CardParameters> & WeaponTargetCardDefinition;

export type EngineEnemyTargetCardDefinition = EnemyTargetCardFunctionality<CardParameters> & EnemyTargetCardDefinition;

export type EngineScanTargetCardDefinition = ScanTargetCardFunctionality<CardParameters> & ScanTargetCardDefinition;

export type EngineSystemTargetCardDefinition = SystemTargetCardFunctionality<CardParameters> & SystemTargetCardDefinition;

export type EngineLocationTargetCardDefinition = LocationTargetCardFunctionality<CardParameters> & LocationTargetCardDefinition;

export type EngineShipTargetCardDefinition = ShipTargetCardFunctionality<CardParameters> & ShipTargetCardDefinition;

export type EngineCardDefinition = EngineNoTargetCardDefinition
    | EngineChoiceTargetCardDefinition
    | EngineWeaponSlotCardDefinition
    | EngineWeaponTargetCardDefinition
    | EngineEnemyTargetCardDefinition
    | EngineScanTargetCardDefinition
    | EngineSystemTargetCardDefinition
    | EngineLocationTargetCardDefinition
    | EngineShipTargetCardDefinition;
