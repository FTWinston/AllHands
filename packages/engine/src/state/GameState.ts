import { Schema, type, MapSchema, view } from '@colyseus/schema';
import { ClockTimer } from '@colyseus/timer';
import { Random } from 'common-data/classes/Random';
import { isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { FactionConfig } from 'common-data/features/space/types/FactionConfig';
import { WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import { IRandom } from 'common-data/types/IRandom';
import { ListenableEvent } from 'src/classes/ListenableEvent';
import { IdProvider } from 'src/types/IdProvider';
import { RemovalReason } from 'src/types/RemovalReason';
import { FactionRegistry } from '../classes/FactionRegistry';
import { GameStatus } from '../types/GameStatus';
import { CrewState } from './CrewState';
import { EncounterSummaryState } from './EncounterSummaryState';
import { FactionState } from './FactionState';
import { FieldState } from './FieldState';
import { GameObject } from './GameObject';
import { HailState } from './HailState';
import { ObjectiveState } from './ObjectiveState';
import { PromptState } from './PromptState';
import { SectorMapState } from './SectorMapState';
import { SectorMessageState } from './SectorMessageState';
import { SensorGhost } from './SensorGhost';
import type { Departures, World } from './World';
import type { GameOutcome, GamePhase } from 'common-data/features/sectors/types/GamePhase';
import type { EncounterOutcome } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { SceneChange } from 'common-data/features/sectors/types/SceneChange';
import type { EncounterId, SectorNodeKind } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';

/**
 * Everything that's synced to clients: the world that game objects are in (see `World`), and what the campaign and the crews' screens show.
 */
export class GameState extends Schema implements World {
    @type('string') gameStatus: GameStatus = 'setup';
    /** Chosen in the lobby, and can be changed while paused. All it does is set the time scale. */
    @type('string') difficulty: GameDifficulty = 'normal';
    /** What this run counts as: the easiest difficulty that any of it has been played at. */
    @type('string') runDifficulty: GameDifficulty = 'normal';
    /** Chosen in the lobby. Whether the crew plays the tutorial before the first sector, which is never so for a run that's being continued. Nothing comes of it yet, as the tutorial isn't built (see docs/encounter-spec-shakedown.md). */
    @type('boolean') startsWithTutorial = false;
    /** Whole seconds until the game starts, once every role is claimed during setup; 0 when not counting down. */
    @type('number') startCountdown = 0;
    /** Whether this is a saved run that's being continued, rather than a new one. */
    @type('boolean') isContinued = false;
    /** Null until the campaign starts. */
    @type('string') phase: GamePhase | null = null;
    @type('string') outcome: GameOutcome | null = null;
    /** The current sector's graph and position (no node details); null before the first sector starts. */
    @type(SectorMapState) map: SectorMapState | null = null;
    /** The sector intro/outro message awaiting tactical's dismissal; null when none. */
    @type(SectorMessageState) message: SectorMessageState | null = null;
    /** Set while every screen fades to black ahead of a scene change (see `changeScene`); null otherwise. */
    @type('string') sceneChange: SceneChange | null = null;
    /** Server-only. How long screens get to fade to black before the scene changes, in real time. Zero changes it straight away, e.g. in tests. */
    sceneChangeDelay = 1100;
    /** The kind of node whose encounter is running, e.g. so the viewscreen can tell a repair station apart; null outside the encounter phase. */
    @type('string') encounterKind: SectorNodeKind | null = null;
    /** Which encounter is running, e.g. so the viewscreen can play its song; null outside the encounter phase. */
    @type('string') encounterId: EncounterId | null = null;
    /** What the running encounter asks of the crew, for the viewscreen to show; null outside the encounter phase, and for encounters with no objective. */
    @type(ObjectiveState) objective: ObjectiveState | null = null;
    /** How the running encounter ended, for the viewscreen to show; null while it's undecided, and outside the encounter phase. */
    @type('string') encounterOutcome: EncounterOutcome | null = null;
    /**
     * How far the running encounter has got towards its objective, from 0 to 1, in hundredths, for the music to follow (see `ObjectiveProgress`).
     * The music picks its song's stage from this. It only goes up during an encounter, and stops once the encounter is decided,
     * unless the encounter sets it itself (see `Encounter.setMusicProgress`). It's 0 outside the encounter phase.
     */
    @type('number') musicProgress = 0;
    /** What's being said over comms, for the viewscreen to show; null when nobody is speaking. See `Encounter.hail`. */
    @type(HailState) hail: HailState | null = null;
    /** Server-only. What's being asked over comms; null when nothing is. See `Encounter.prompt`. */
    private _prompt: PromptState | null = null;
    /** Server-only. Summary of the running encounter; null outside the encounter phase. */
    encounter: EncounterSummaryState | null = null;
    @view() @type({ map: GameObject }) objects = new MapSchema<GameObject>();
    /** The lingering zones that deflectors have left, which aren't game objects (see `FieldState`). */
    @type({ map: FieldState }) fields = new MapSchema<FieldState>();
    @view() @type({ map: CrewState }) crews = new MapSchema<CrewState>();
    @view() @type({ map: FactionState }) factions = new MapSchema<FactionState>();
    public readonly random: IRandom;
    public readonly factionRegistry = new FactionRegistry(this.factions);
    public playerFaction: string | null = null;

    /** What decides whether a ship can leave the encounter, if anything does (see `Campaign`). */
    public departures: Departures | null = null;

    /** Fired whenever an object leaves the game, after it's been removed. */
    readonly objectRemoved = new ListenableEvent<{ object: GameObject; reason: RemovalReason }>();

    /** Fired at the end of every tick, once every object has been updated, with how much game time it took. */
    readonly ticked = new ListenableEvent<number>();

    /** What's being asked over comms; null when nothing is. See `Encounter.prompt`. */
    get prompt(): PromptState | null {
        return this._prompt;
    }

    /** Each crew's ship carries it to that crew's viewscreen and tactical, as nobody else needs it (see `PlayerShip.comms`). */
    set prompt(prompt: PromptState | null) {
        this._prompt = prompt;
        for (const crew of this.crews.values()) {
            crew.setPrompt(prompt);
        }
    }

    /** The current scaled game time, in milliseconds. Use this instead of clock.currentTime for all game logic. */
    public currentTime: number;

    /** Multiplier applied to all time-dependent logic. A value of 2 makes everything run twice as fast. */
    public timeScale: number;

    /** Dev tools: when set, each encounter starts with its objective already met and nothing spawned. */
    public devAutoWin = false;

    constructor(private readonly idPool: IdProvider, private readonly clock: ClockTimer, timeScale: number = 1, random?: IRandom) {
        super();
        this.random = random ?? new Random(Math.random);
        this.currentTime = clock.currentTime;
        this.timeScale = timeScale;
    }

    /** Maps scenario-authored `scenarioId`s to the runtime id of the most recently added object that declared them. */
    private readonly scenarioIdIndex = new Map<string, string>();

    public getNewId(): string {
        return this.idPool.getId();
    }

    public add(object: GameObject) {
        this.objects.set(object.id, object);

        if (object.scenarioId !== null) {
            this.scenarioIdIndex.set(object.scenarioId, object.id);
        }
    }

    /**
     * Resolves a scenario-authored id (see `GameObjectSetupInfo.id`) to the live game object
     * that currently owns it, if any.
     */
    public getObjectByScenarioId(scenarioId: string): GameObject | undefined {
        const id = this.scenarioIdIndex.get(scenarioId);
        return id !== undefined ? this.objects.get(id) : undefined;
    }

    public addField(field: FieldState) {
        this.fields.set(field.id, field);
    }

    public removeField(field: FieldState) {
        if (this.fields.delete(field.id)) {
            this.idPool.releaseId(field.id);
        }
    }

    /** Remove every field, e.g. at the end of an encounter. */
    public clearFields() {
        for (const field of [...this.fields.values()]) {
            this.removeField(field);
        }
    }

    public initFactions(configs: readonly FactionConfig[], playerFaction: string) {
        this.factionRegistry.init(configs);
        this.playerFaction = playerFaction;
    }

    /** Does nothing if it's gone already, as its id would be given to two others if it were released twice. */
    public remove(object: GameObject, reason: RemovalReason = 'destroyed') {
        if (this.objects.get(object.id) !== object) {
            return;
        }

        // Views must be updated while the object is still attached to `objects`; once it's
        // deleted its parent link is gone and the view can't queue the DELETE for clients.
        if (this.gameStatus === 'active') {
            for (const crew of this.crews.values()) {
                crew.removeObjectFromViews(object);
            }
        }

        this.objects.delete(object.id);

        if (object.scenarioId !== null && this.scenarioIdIndex.get(object.scenarioId) === object.id) {
            this.scenarioIdIndex.delete(object.scenarioId);
        }

        this.idPool.releaseId(object.id);

        // A sensor ghost is a false contact, not an object that left the game, so nothing that watches for objects leaving (objectives, the campaign) is told.
        if (!(object instanceof SensorGhost)) {
            this.objectRemoved.triggerListeners({ object, reason });
        }
    }

    /** What's waiting on `setTimeout`, and the game time that each is due. */
    private delayed: { dueTime: number; callback: () => void }[] = [];

    /**
     * Schedule a callback after a delay in game time, so it waits while the game is paused, and keeps up with changes to timeScale.
     * Use this instead of clock.setTimeout for all game logic delays.
     */
    public setTimeout(callback: () => void, delay: number) {
        this.delayed.push({ dueTime: this.currentTime + delay, callback });
    }

    /** Forget everything that's waiting on `setTimeout`, e.g. at the end of an encounter, so a torpedo in flight doesn't land after it. */
    public clearDelayed() {
        this.delayed = [];
    }

    private runDelayed() {
        const due = this.delayed.filter(({ dueTime }) => dueTime <= this.currentTime);
        if (due.length > 0) {
            // Taken out first, as these can schedule more.
            this.delayed = this.delayed.filter(({ dueTime }) => dueTime > this.currentTime);
            due.sort((a, b) => a.dueTime - b.dueTime);

            try {
                while (due.length > 0) {
                    due.shift()!.callback();
                }
            } finally {
                // If one of them threw, those after it are still waiting.
                this.delayed.push(...due);
            }
        }
    }

    /**
     * Fade every screen to black, then make the change once they are. Screens fade back in once `sceneChange` clears.
     * They take the same real time to fade whatever the time scale, so it doesn't apply to this.
     * Returns false, doing nothing, if a scene change is already under way.
     */
    public changeScene(kind: SceneChange, change: () => void): boolean {
        if (this.sceneChange) {
            return false;
        }

        if (this.sceneChangeDelay <= 0) {
            change();
            return true;
        }

        this.sceneChange = kind;
        this.clock.setTimeout(() => {
            this.sceneChange = null;
            change();
        }, this.sceneChangeDelay);
        return true;
    }

    /**
     * Ship systems (card draws, timers) only run during an encounter, other than at a station, of a game that has not ended; game time itself always advances.
     * With no campaign running at all, as in many tests, they always run.
     */
    public get isSimulatingSystems(): boolean {
        if (this.phase === null) {
            return true;
        }

        return this.phase === 'encounter' && this.gameStatus !== 'ended' && !isStationKind(this.encounterKind);
    }

    /** If something in this throws, such as a faulty card, the rest of the tick still happens before the first error is thrown on, so one ship's fault doesn't stop everything else. */
    public tick(deltaTime: number) {
        const scaledDelta = deltaTime * this.timeScale;
        this.currentTime += scaledDelta;

        const errors: unknown[] = [];
        const attempt = (update: () => void) => {
            try {
                update();
            } catch (error) {
                errors.push(error);
            }
        };

        attempt(() => this.runDelayed());

        for (const object of this.objects.values()) {
            attempt(() => object.tick(scaledDelta, this.currentTime));
        }

        if (this.isSimulatingSystems) {
            for (const field of [...this.fields.values()]) {
                attempt(() => field.update(this.currentTime));
            }
        }

        attempt(() => this.ticked.triggerListeners(scaledDelta));

        if (errors.length > 0) {
            throw errors[0];
        }
    }

    /**
     * Send a weapon effect message to all crews that have visibility of either object involved.
     */
    public broadcastWeaponEffect(effect: WeaponEffect) {
        const targetId = 'targetId' in effect ? effect.targetId : undefined;

        for (const crew of this.crews.values()) {
            const ship = crew.ship;
            if (!ship) {
                continue;
            }

            const canSee = (id: string | undefined) => id !== undefined && (ship.id === id || ship.knownObjects.has(id));

            if (canSee(effect.sourceId) || canSee(targetId)) {
                crew.sendWeaponEffect(effect);
            }
        }
    }
}
