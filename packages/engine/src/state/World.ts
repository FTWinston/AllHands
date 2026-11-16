import type { FieldState } from './FieldState';
import type { GameObject } from './GameObject';
import type { Ship } from './Ship';
import type { FactionRegistry } from '../classes/FactionRegistry';
import type { RemovalReason } from '../types/RemovalReason';
import type { Delayed } from '@colyseus/timer';
import type { Vector2D } from 'common-data/features/space/types/Vector2D';
import type { WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import type { IRandom } from 'common-data/types/IRandom';

/**
 * The space that game objects are in, as they see it: what else is there, the time, chance, and who's on whose side.
 * Game objects, their systems, their AI and the cards they play only use this, rather than the whole `GameState`,
 * which also holds what the campaign and the crews' screens need. `GameState` is the one there is.
 */
export interface World {
    /** The current scaled game time, in milliseconds. Use this instead of clock.currentTime for all game logic. */
    readonly currentTime: number;
    /** Multiplier applied to all time-dependent logic. A value of 2 makes everything run twice as fast. */
    readonly timeScale: number;
    readonly random: IRandom;
    /** Every object in the game, by id. Use `add` and `remove` to change what's there. */
    readonly objects: ReadonlyMap<string, GameObject>;
    readonly factionRegistry: FactionRegistry;
    /** The faction the player ships are in; null until factions are set up. */
    readonly playerFaction: string | null;
    /** Ship systems (card draws, timers) only run while this is true; game time itself always advances. */
    readonly isSimulatingSystems: boolean;
    /** What decides whether a ship can leave the encounter, if anything does. */
    readonly departures: Departures | null;

    getNewId(): string;
    add(object: GameObject): void;
    remove(object: GameObject, reason?: RemovalReason): void;
    /** Resolves a scenario-authored id (see `GameObjectSetupInfo.id`) to the live game object that currently owns it, if any. */
    getObjectByScenarioId(scenarioId: string): GameObject | undefined;
    /** Leave a false contact at a position, for a time in milliseconds. Hostile AI ships that sense it go there rather than for the ship that left it. */
    addDecoy(owner: GameObject, position: Vector2D, duration: number): void;
    /** The false contacts there are now. Only the AI is fooled by them (see `Commander`). */
    getDecoys(): readonly SensorDecoy[];
    /** Adds a lingering zone that a deflector has left (see `FieldState`), which isn't a game object. */
    addField(field: FieldState): void;
    removeField(field: FieldState): void;
    /** Schedule a callback after a delay in game time, adjusted by the time scale. Use this instead of clock.setTimeout for all game logic delays. */
    setTimeout(callback: () => void, delay: number): Delayed;
    /** Send a weapon effect message to all crews that have visibility of either object involved. */
    broadcastWeaponEffect(effect: WeaponEffect): void;
}

/** A false contact left by a ship (see `World.addDecoy`). */
export interface SensorDecoy {
    /** The id of the ship that left it. */
    ownerId: string;
    position: Vector2D;
    endTime: number;
}

/** What decides whether a ship can leave the encounter (see `World.departures`). */
export interface Departures {
    /** The ship warps away, if it can. Returns whether it did. */
    warpAway(ship: Ship): boolean;
}
