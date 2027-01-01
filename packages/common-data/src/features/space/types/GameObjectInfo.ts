import { IArray, IMap } from '@colyseus/react';
import { CardInstance } from 'src/features/cards/types/CardInstance';
import { OutfitBundleInfo, RoleCardInfo, SalvageCardInfo } from 'src/features/cards/types/CardRewardInfo';
import { NonEncounterCardInfo } from 'src/features/cards/types/NonEncounterCardInfo';
import { CardType, EnemyTargetedCardType, UntargetedCardType } from 'src/features/cards/utils/cardDefinitions';
import { CommsInfo } from 'src/features/sectors/types/CommsInfo';
import { SectorDestinationInfo } from 'src/features/sectors/types/SectorDestinationInfo';
import { CrewRoleName } from 'src/features/ships/types/CrewRole';
import { ShipSystem } from 'src/features/ships/types/ShipSystem';
import { SystemEffectInstance } from 'src/features/ships/types/SystemEffectDefinition';
import { SystemSide } from 'src/features/ships/types/SystemSide';
import { CardCooldown, Cooldown } from 'src/types/Cooldown';
import { ReadonlyKeyframes } from './Keyframes';
import { ObjectAppearance } from './ObjectAppearance';
import { Position } from './Position';
import { RelationshipType } from './RelationshipType';
import { Vector2D } from './Vector2D';
import type { ShieldTuningEffect } from 'src/features/ships/utils/shieldStats';

export type ObjectId = string;

/**
 * How a faction regards other factions, keyed by faction id (mirrors `FactionState.relations`
 * for a single faction).
 *
 * On the engine side this is a `MapSchema` (satisfies `IMap`); once it reaches a React
 * component via `useRoomState`, `@colyseus/react` snapshots it into a plain readonly
 * `Record` instead. Consumers that need to read a value out of this should use
 * `getDisplayRelationship`, which already handles both shapes.
 */
export type FactionRelationshipMap = IMap<string, RelationshipType> | Readonly<Record<string, RelationshipType>>;

/**
 * Identifies who is viewing the scene, for display-relationship purposes: their own ship
 * (so it can be recognised as Self), their faction, and that faction's relations towards
 * other factions.
 */
export interface RelationshipViewer {
    shipId: string | null;
    faction: string | null;
    relations: FactionRelationshipMap | null;
}

export interface GameObjectInfo {
    id: ObjectId;
    name: string;
    appearance: ObjectAppearance;
    /** Faction id, or null for unaffiliated objects (e.g. asteroids). */
    faction: string | null;
    motion: ReadonlyKeyframes<Position>;
    /**
     * True for a sensor ghost: a false contact that looks like a ship, but has nothing behind it.
     * It's only sent to those who aren't fooled by it (its own side), so it's absent for everyone else, who take it for a real ship.
     */
    isSensorGhost?: boolean;
}

export interface SystemInfo {
    powerLevel: number;
    /** How many of this system's cards are undamaged. */
    health: number;
    maxHealth: number;
}

/** Every system's power and health, without its cards (see `PlayerShipInfo.systemSummaries`). */
export type SystemSummariesInfo = Record<ShipSystem, SystemInfo>;

export interface CrewSystemInfo extends SystemInfo {
    hand: IArray<CardInstance>;
    deck: IArray<CardInstance>;
    cardGeneration: Cooldown | null;
    /** Shown instead of the system's display while outside an encounter; empty during one (see `NonEncounterCardInfo`). */
    nonEncounterCards: IArray<NonEncounterCardInfo>;
    /** Cards on sale to this crew member at a shop station for their role (see `getShopRole`), each for its price (see `getShopCardPrice`). Empty elsewhere. */
    shopCards: IArray<CardInstance>;
    /** The type of the deck card this crew member placed a work order for, which is delivered at the next station. Null when there's none. */
    pendingOrder: CardType | null;
    /** Ids of the deck cards this crew member could place a work order for, at a shop station for another crew member. Empty elsewhere. */
    orderableCardIds: IArray<number>;
    /** Cards delivered by this crew member's work order, to choose one of for free. Lost on leaving the station. Empty when there's no delivery. */
    deliveryCards: IArray<CardInstance>;
    /**
     * The most cards this system's deck can hold, which also caps its health (see `SystemSetupInfo.maxDeckSize`).
     * A card gained when it's full still goes into the deck, and the crew member sells cards until it's back down to this.
     */
    maxDeckSize: number;
}

export interface HelmSystemInfo extends CrewSystemInfo {
    activeManeuver: CardCooldown | null;
    /** How many levels of Momentum the helm holds: the level of the `momentum` effect on the helm system. */
    momentumLevel: number;
    /** When the ship next loses a level of Momentum, as it has been still for a while. Null while it's moving, or has none. */
    momentumFade: Cooldown | null;
    /** The window in which starting a maneuver would add a level of Momentum. Null outside it, e.g. while a maneuver is being flown, or after one was cut short. */
    followOn: Cooldown | null;
    /** How much harder the ship is to hit just now, in percentage points: what an enemy's hit roll subtracts. Nothing like as much with no maneuver being flown. */
    currentEvasion: number;
    /** Whether the maneuver being flown is a Gun Platform one, which Hold Fast can extend. */
    flyingSteadyPlatform: boolean;
}

export interface WeaponSlotInfo {
    id: string;
    card: CardInstance | null;
    modifiers?: IMap<string, number>;
    decay?: Cooldown | null;
    charge: number;
    /** Whether the weapon has been given a modifier card, or been recharged, after which it can't be given one. */
    modified: boolean;
    /** Whether the weapon has reached full charge since it was slotted (or went back to being charged, if it has the `rechargeable` trait). It can't fire before this, unless it has a hair trigger. */
    hasBeenFullyCharged: boolean;
    /** How much charge a hair-trigger weapon fired before it was full has taken off its total, as it can't be charged again. */
    expendedCharge?: number;
    /**
     * The id of the target a weapon with a `drainPerSecond` parameter is active on, having been fired at it. Empty (or absent) while it isn't active.
     * While it's active, it loses charge steadily (shown by `decay`) and can't be fired again. It ends when its charge runs out.
     */
    activeTargetId?: string;
    /** While a cumbersome weapon that has been fired holds its aim: how long until it shoots (see `cumbersomeAimTime`). Null (or absent) while it isn't aiming. */
    aim?: Cooldown | null;
}

export interface ScannedWeaponSlotInfo {
    id: string;
    card: CardInstance | null;
    modifiers?: IMap<string, number>;
    charge: number;
    /** The modifier card played onto this weapon, if any. */
    modifierCard: CardType | null;
}

export interface SubTargetInfo {
    /** Unique key for this sub-target. System targets use just the system name; vulnerability targets use 'system:vulnerabilityId'. */
    id: string;
    system: ShipSystem;
    /**
     * The aspect (see `FiringSolution.targetAspect`) the target ship has to be seen from to see this straight on: the side of it the system is on (see `getSideAspect`).
     * It can be hit from most angles, but not from the far side of the ship (see `isFacingSubTarget`). Null for one that can be hit from anywhere,
     * which clients get as undefined, as a value that's never been set isn't sent to them.
     * A vulnerability can be on a different side to its system.
     */
    aspect?: number | null;
    /**
     * How far round from that aspect it can be hit from, in radians, either way (see `isFacingSubTarget`). Left out, that of a system (`subTargetFacingArc`).
     * A vulnerability's is narrower (`vulnerabilityFacingArc`), so it can only be hit from off its own side.
     */
    arc?: number;
    /** Set if this is a weak point that a science deflector opened, or is opening. */
    weakPoint?: WeakPointInfo | null;
}

/**
 * A weak point that a deflector has made on a ship's system. It takes a while to form, then stays open for a while: the next shot to hit it then does more damage, and closes it.
 * On the ship itself it's the `weakPointForming` effect, then the `weakPoint` one.
 */
export interface WeakPointInfo {
    /** How much more damage, in percent, the next shot to hit it does. */
    damageBonus: number;
    /** Whether it can be hit yet. Until then, it's still forming. */
    isOpen: boolean;
    /** How long until it opens or, once it has, until it closes. */
    progress: Cooldown | null;
}

export interface TargetSubTargets {
    subTargets: IArray<SubTargetInfo>;
}

export interface TacticalSystemInfo extends CrewSystemInfo {
    subTargetsByTarget: IMap<string, TargetSubTargets>;
    slots: IArray<WeaponSlotInfo>;
    /** The id of the ship that Lock is held against. Empty while there's no Lock. */
    lockTargetId: string;
    /** How many levels of Lock are held against that ship: the level of the `lock` effect on the tactical system. */
    lockLevel: number;
    /** The id of the object that tactical's client is showing as its target, which the rest of the crew's screens mark. Empty if none. */
    selectedTargetId?: string;
    /** Whether weapons can't fire just now, as the Hold Fire card says. */
    holdingFire?: boolean;
    /** The id of the ship whose crew systems can all be aimed at, as the Called Shot card says. Empty if there's none. */
    calledShotTargetId?: string;
    /** Percentage points that the way the helm is flying the ship adds to the chance of its weapons hitting: positive while it's holding steady, negative while it's flying an evasive pattern. */
    helmAccuracy?: number;
    /** The id of the ship whose evasion the weapons ignore, as the helm is shadowing it from within its rear arc. Empty if there's none. */
    helmEvasionIgnoredId?: string;
    /** The power that the helm's Attack Run is adding to the tactical system. Zero if it isn't. */
    helmAttackRunPower?: number;
    /** The id of the ship whose side the helm is working, while the ship is off that side (see the Work the Angle cards). Empty if there's none. */
    helmWorkedSideTargetId?: string;
    /** Which side of that ship it is, or empty. */
    helmWorkedSide?: SystemSide | '';
    /** The percentage points added to the accuracy of shots at systems on that side. */
    helmWorkedSideAccuracy?: number;
}

export interface ScannedEngineerTileInfo {
    /** The ship system this tile represents. */
    system: ShipSystem;
    power: number;
    health: number;
    /** Which side of the ship it's on, if any, for effects that depend on it. */
    side?: SystemSide | null;
    effects: IArray<SystemEffectInstance>;
}

export interface ScannedSystemOrderInfo {
    /** The index in `shipSystems` of the system in each of a target's four scan slots, or 0 for a slot not yet identified (the hull is never scanned). */
    order: IArray<number>;
}

export interface ScannedBaseInfo {
    targetId: string;
    /** The scanned system's current power level. */
    power: number;
    /** Which side of the ship the scanned system is on, if any, for effects that depend on it. */
    side?: SystemSide | null;
    /** The status effects on the scanned system. */
    effects: IArray<SystemEffectInstance>;
    /**
     * The cards in the scanned system's hand, once science has read it (with a scan card dropped on a revealed system), kept up to date as they're drawn and played.
     * Null while the hand hasn't been read: reading it lasts only as long as science goes on scanning this system.
     */
    hand: IArray<CardInstance> | null;
}

export interface ScannedHelmInfo extends ScannedBaseInfo {
    activeManeuver: CardInstance | null;
    /** When the active maneuver started, and when it will end. */
    maneuverProgress: Cooldown | null;
    evasionChance: number;
}

export interface ScannedTacticalInfo extends ScannedBaseInfo {
    /** The id of the object that the scanned ship's tactical is aiming at, which can be the ship scanning it. Empty if there's none. */
    aimedAtId: string;
    weaponSlots: IArray<ScannedWeaponSlotInfo>;
}

export interface ScannedScienceInfo extends ScannedBaseInfo {
    scanSystem: ShipSystem | null;
    deflectorCard: CardInstance | null;
}

export interface ScannedEngineerInfo extends ScannedBaseInfo {
    engineerTiles: IArray<ScannedEngineerTileInfo>;
}

/** The hull of the ship that science is scanning, which science and tactical can both see. */
export interface ScannedHullInfo {
    /** Empty while science isn't scanning a ship. */
    targetId: string;
    health: number;
    maxHealth: number;
    shield: number;
    /** The ship's shield capacity. */
    maxShield: number;
    /** The ship's current shield tuning, if any. */
    shieldTuning: ShieldTuningEffect | null;
}

export interface ScienceSystemInfo extends CrewSystemInfo {
    modifierSlotCard: CardInstance | null;
    substanceSlotCard: CardInstance | null;
    deliverySlotCard: CardInstance | null;
    deflectorCard: CardInstance;
    /** The time after firing the deflector in which it can't be fired again, or null when it's ready. */
    deflectorCooldown: Cooldown | null;
    scannedShipId: string | null;
    systemOrderByTarget: IMap<string, ScannedSystemOrderInfo>;
    /** The deflector that would best open up the system being scanned, as its card, if science has found a vulnerability there. */
    identifiedVulnerability: EnemyTargetedCardType | null;
    /** The weak point on that system, if a deflector has made one. */
    weakPoint: WeakPointInfo | null;
    /** Whether the system being scanned has a vulnerability that science hasn't found yet. */
    canFindVulnerability: boolean;
    scannedHelm: ScannedHelmInfo | null;
    scannedTactical: ScannedTacticalInfo | null;
    scannedScience: ScannedScienceInfo | null;
    scannedEngineer: ScannedEngineerInfo | null;
    /** Long range sensor readings of the nodes the ship can travel to next; empty except on the sector map. */
    destinations: IArray<SectorDestinationInfo>;
    /** How much Insight science holds, which some of its cards spend. */
    insight: number;
    /** The game time at which science last found a sensor ghost where it expected a ship, or 0 if it never has. */
    ghostExposedTime?: number;
}

export interface EngineerSystemTileInfo {
    system: ShipSystem;
    /** Which side of the ship it's on, if any, for effects that depend on it. */
    side?: SystemSide | null;
    power: number;
    /** How many of the system's cards work, including stabilised ones. */
    health: number;
    /** How many cards the system has, other than expendable ones: health, plus damaged and critically damaged cards. */
    maxHealth: number;
    /** How much of the system's health is from stabilised cards, which are critically damaged if they're damaged again. */
    stabilised: number;
    /** How many of the system's cards are damaged, and so can be repaired. */
    damaged: number;
    /** How many of the system's cards are critically damaged, and so can't be repaired. */
    critical: number;
    effects: IArray<SystemEffectInstance>;
    generating: boolean;
    /** The system's own hand, so the engineer can see it. Hull and reactor cards only pass through their hand as they're played. */
    hand: IArray<CardInstance>;
    /** The system's own deck, in draw order. */
    deck: IArray<CardInstance>;
}

/** The hull's engineer tile, which also has the hull's shields. */
export interface HullSystemTileInfo extends EngineerSystemTileInfo {
    system: 'hull';
    shield: number;
    /** The hull's shield capacity, which stays known while the shields are down. */
    maxShield: number;
}

/** Whether an engineer tile is the hull's, which always has the hull's extra fields. */
export function isHullSystemTile<T extends { system: ShipSystem }>(tile: T): tile is T & Pick<HullSystemTileInfo, 'system' | 'shield' | 'maxShield'> {
    return tile.system === 'hull';
}

export interface EngineerSystemInfo extends CrewSystemInfo {
    systems: IArray<EngineerSystemTileInfo>;
    repairCapacity: number;
    maxRepairCapacity: number;
}

export interface ShipInfo extends GameObjectInfo {
    hullState: SystemInfo;
    helmState: HelmSystemInfo;
    scienceState: ScienceSystemInfo;
    tacticalState: TacticalSystemInfo;
    engineerState: EngineerSystemInfo;
    /** The hull of the ship that science is scanning, from when it first scans any of that ship's systems until it scans another ship, or loses this one. */
    scannedHull: ScannedHullInfo;
    /** The id of the ship that this one is holding in its tractor beam, or empty. Synced to everyone, as the beam is there for all to see. */
    tractorTargetId?: string;
}

export interface PlayerShipInfo extends ShipInfo {
    /** The ship's currency, earned by completing encounters (see `antimatterRewards`). Only synced to the ship's own crew and game client. */
    antimatter: number;

    /** How many work orders the ship's crew has placed this game, which raises the price of the next (see `getOrderPrice`). Synced like `antimatter`. */
    ordersPlaced: number;

    /**
     * Non-expendable card types the crew has seen, starting with those its game client knew from earlier games.
     * The game client adds new ones to its known cards. Only synced to the ship's game client.
     */
    seenCardTypes: IArray<CardType>;

    /** What's coming in over comms that the crew has to deal with. Only synced to the ship's game client and tactical. */
    comms: CommsInfo;

    /**
     * A short, distinct label for each other object this ship's crew has known of, by object id, such as "Alpha": what the crew calls it, as names can be shared.
     * Synced to the ship's game client, helm, science and tactical, so every screen labels a contact the same.
     */
    contactLabels?: IMap<string, string>;

    /** The id of the object that tactical is aiming at, or empty. Synced to the ship's game client and helm, which can't see tactical's own state. */
    tacticalTargetId?: string;

    /** The id of the ship that science is scanning, or empty. Synced to the ship's game client and helm, which can't see science's own state. */
    scienceTargetId?: string;

    /** How many levels of Lock each other ship that this one knows of holds against it, by that ship's id. Only synced to the ship's tactical, to warn of it. */
    locksAgainst?: IMap<string, number>;

    /**
     * The power and health of all six systems, kept up to date as they change, e.g. for the music to follow.
     * Only synced to the ship's game client, which isn't sent the helm, engineer or reactor systems themselves.
     */
    systemSummaries: SystemSummariesInfo;

    /** Cards salvaged after a successful fight, one for each of three crew members, until one is taken or they're scrapped. Synced to the ship's game client and crew. */
    salvage: IArray<SalvageCardInfo>;

    /** The crew member who chooses which salvaged card the ship takes, while there's salvage, otherwise empty. Synced like `salvage`. */
    salvageChooser: CrewRoleName | '';

    /** Whether the chooser is holding the salvage out of the way, so the viewscreen can show the sector map behind it. Synced to the ship's game client. */
    salvageHidden: boolean;

    /** Bundles offered at an outfitting station after the first sector, until the crew agree on one. Synced like `salvage`. */
    outfitBundles: IArray<OutfitBundleInfo>;

    /** The index into `outfitBundles` that each crew member has voted for, keyed by their role. Synced like `salvage`. */
    bundleVotes: IMap<string, number>;

    /** The cards offered at the first sector's outfitting station, for each crew member to choose one of their own, until they have. Synced like `salvage`. */
    outfitPicks: IArray<RoleCardInfo>;
}

export interface SystemSetupInfo {
    cards: CardType[];
    initialHandSize: number;
    maxPowerLevel: number;
    /** Which side of the ship a crew system is on, if not where it usually is (see `defaultSystemSides`). The hull and reactor are on no side. */
    side?: SystemSide;
    /** The most cards a crew system's deck can hold, which also caps its health. Defaults to `defaultMaxDeckSize`. */
    maxDeckSize?: number;
}

export interface NonCrewSystemSetupInfo extends SystemSetupInfo {
    cards: UntargetedCardType[];
}

export interface TacticalSystemSetupInfo extends SystemSetupInfo {
    numSlots: number;
}

export interface GameObjectSetupInfo {
    name: string;
    appearance: ObjectAppearance;
    faction?: string;
    /**
     * Stable, author-chosen identifier used only to let *other parts of the same scenario*
     * (e.g. an AI ship's `guard-ship` goal, or a future victory condition) refer to this
     * object. This is unrelated to `GameObjectInfo.id`, the runtime id assigned from the
     * server's id pool once the object is actually created: that id isn't known until then,
     * and isn't stable (ids are reused once released), so scenario files can't reference it
     * directly. Once the object exists, this scenario-authored id is available at runtime as
     * `GameObject.scenarioId`.
     *
     * Should be unique within a scenario. If several spawned objects share the same id (e.g.
     * multiple player ships in multi-crew mode, or several respawns of the same enemy
     * template), a lookup by this id resolves to whichever of them was added most recently.
     */
    id?: string;
}

export interface ShipSetupInfo extends GameObjectSetupInfo {
    position: Position;
    hull: NonCrewSystemSetupInfo;
    reactor: NonCrewSystemSetupInfo;
    helm: SystemSetupInfo;
    science: SystemSetupInfo;
    tactical: TacticalSystemSetupInfo;
    engineer: SystemSetupInfo;
}

export type PlayerShipSetupInfo = Omit<ShipSetupInfo, 'faction'>;

export type AiGoalInfo
    /**
     * `prefer` is a ship to go after ahead of any other hostile, unless another is very much closer.
     * Like `guard-ship`'s `shipId`, it can be the scenario-authored `id` of an object in the same batch.
     */
    = | { type: 'search-and-destroy'; prefer?: string }
        | { type: 'defend-position'; position: Position; radius: number }
        /**
         * Fly to each waypoint in turn, then hold at the last. The ship doesn't turn aside for anything on the way,
         * though it still shoots at whatever hostiles come within reach.
         */
        | { type: 'travel-route'; waypoints: Vector2D[]; arrivalRadius: number }
        /**
         * `shipId` is normally a live runtime object id. When authored in a scenario file
         * (where the runtime id can't be known in advance) it should instead be the target
         * object's scenario-authored `id` (see `GameObjectSetupInfo.id`); the engine resolves
         * it to the real id once the referenced object exists.
         */
        | { type: 'guard-ship'; shipId: string };

/** 'flee' is commander-reachable at runtime, but not setup-selectable. */
export type AiGoalType = AiGoalInfo['type'] | 'flee';

export interface AiPriorities {
    helm?: number;
    tactical?: number;
    science?: number;
    engineer?: number;
}

export interface AiShipSetupInfo extends ShipSetupInfo {
    goal: AiGoalInfo;
    /** 0..1 decision quality. 1 plays as well as the AI can; 0 is shambolic. */
    skill: number;
    /** Hull fraction below which the commander flees. Default 0.25; 0 = never flees. */
    fleeThreshold?: number;
    /** Per-role weighting, default 1 each. Affects engineer power allocation and officer thresholds. */
    priorities?: AiPriorities;
}
