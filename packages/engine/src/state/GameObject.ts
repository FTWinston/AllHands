import { ArraySchema, Schema, type, view } from '@colyseus/schema';
import { otherHelmClientRole, otherScienceClientRole, otherShipClientRole, otherTacticalClientRole, ownHelmClientRole, ownShipClientRole, ownTacticalClientRole } from 'common-data/features/ships/types/CrewRole';
import { Damage } from 'common-data/features/space/types/Damage';
import { GameObjectInfo, GameObjectSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import { ObjectAppearance } from 'common-data/features/space/types/ObjectAppearance';
import { Position } from 'common-data/features/space/types/Position';
import { interpolatePosition } from 'common-data/features/space/utils/interpolate';
import { IRandom } from 'common-data/types/IRandom';
import { MotionKeyframe } from './MotionKeyframe';
import type { World } from './World';

export abstract class GameObject extends Schema implements GameObjectInfo {
    constructor(
        protected readonly world: World,
        setup: GameObjectSetupInfo
    ) {
        super();
        this.id = world.getNewId();
        this.scenarioId = setup.id ?? null;
        this.name = setup.name;
        this.faction = setup.faction ?? null;
        this.appearance = setup.appearance;
    }

    @type('string') public readonly id: string;

    /**
     * Scenario-authored id from the setup info's `id` field, if any (see
     * `GameObjectSetupInfo.id`). Used only to resolve scenario-authored references; not sent
     * to clients.
     */
    public readonly scenarioId: string | null;

    @view(ownHelmClientRole | ownShipClientRole | otherHelmClientRole | otherShipClientRole | otherTacticalClientRole | otherScienceClientRole)
    @type('string') public readonly name: string;

    @view(ownHelmClientRole | ownShipClientRole | otherHelmClientRole | otherShipClientRole | otherTacticalClientRole | otherScienceClientRole)
    @type('string') public readonly appearance: ObjectAppearance;

    @type('string') public readonly faction: string | null;

    @view(ownHelmClientRole | ownShipClientRole | otherHelmClientRole | otherShipClientRole | ownTacticalClientRole | otherTacticalClientRole)
    @type([MotionKeyframe]) motion = new ArraySchema<MotionKeyframe>();

    getPosition(currentTime: number): Position {
        return interpolatePosition(this.motion, currentTime);
    }

    public get random(): IRandom {
        return this.world.random;
    }

    public tick(_deltaTime: number, _currentTime: number) {}

    /**
     * Resolves any scenario-authored references this object holds (e.g. an AI ship's
     * `guard-ship` goal) from `scenarioId`s to real runtime ids, now that the rest of its
     * batch (see `Encounter.spawnObjects`) has been created. No-op by default; overridden
     * where relevant.
     */
    resolveScenarioReferences(): void {}

    /** Apply damage to this object, and return how much of it got through. */
    damage(_damage: Damage): number {
        // Can't damage an arbitrary game object, but subclasses can override this to be damageable.
        return 0;
    }

    /** Whether this is still in the game. Once it isn't, its id can belong to something else. */
    protected get isInGame(): boolean {
        return this.world.objects.get(this.id) === this;
    }

    destroy() {
        this.world.remove(this);
    }
}
