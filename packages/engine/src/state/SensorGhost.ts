import { entity, type, view } from '@colyseus/schema';
import { knowsGhostClientRole } from 'common-data/features/ships/types/CrewRole';
import { MobileObject } from './MobileObject';
import { MotionKeyframe } from './MotionKeyframe';
import type { GameObject } from './GameObject';
import type { Ship } from './Ship';
import type { SystemState } from './systems/SystemState';
import type { World } from './World';

/** How far ahead, in milliseconds, a ship's motion is looked at to tell which way it's going, and how fast: far enough to average out the way a maneuver eases in. */
const velocityLookAhead = 1000;

/**
 * A false contact that a ship leaves behind (see the Sensor Ghost card): an object in space that looks exactly like that ship,
 * with its appearance, name and faction, flying on the way the ship was going when it was left, for a while.
 *
 * To those it fools (ships hostile to it) it's indistinguishable from a ship, so it turns up in their lists of targets, and in the AI's.
 * To everyone else it's sent with `isSensorGhost` set, so that it can be drawn as a ghost, and isn't offered as a target.
 * It's the opposite of a field (see `FieldState`), which is kept out of `World.objects` so that it's never taken for a ship:
 * a ghost is in there so that it's taken for one, but it's not a `Ship`, so everything that really is about ships passes it by.
 *
 * Anything that's played on it, or fired at it, is spent, and it vanishes (see `expose`). It also vanishes once its time is up,
 * and if the ship that left it is gone, and it's never counted as an object leaving the game (see `World.remove`).
 */
@entity
export class SensorGhost extends MobileObject {
    /**
     * `duration` is how long it lasts, in milliseconds. It can be turned away from the ship's course, by an angle in radians, and go at some speed at least, in units a second,
     * the way the ship is facing if it isn't moving.
     */
    constructor(world: World, owner: Ship, duration: number, { turn = 0, minSpeed = 0 } = {}) {
        const now = world.currentTime;
        const start = owner.getPosition(now);
        const ahead = owner.getPosition(now + velocityLookAhead);

        // It carries on at the speed (and in the direction) that the ship is moving in at this moment, and keeps the ship's facing. A ship that's still leaves a ghost that's still.
        const shipSpeed = Math.hypot(ahead.x - start.x, ahead.y - start.y) / velocityLookAhead;
        // A ship's angle goes the opposite way round to Math.atan2's.
        const course = (shipSpeed > 0 ? Math.atan2(start.y - ahead.y, ahead.x - start.x) : start.angle) + turn;
        const speed = Math.max(shipSpeed, minSpeed / 1000);
        const velocityX = Math.cos(course) * speed;
        const velocityY = -Math.sin(course) * speed;
        const angle = start.angle + turn;

        super(
            world,
            { name: owner.name, appearance: owner.appearance, faction: owner.faction ?? undefined },
            new MotionKeyframe(now, start.x, start.y, angle),
            new MotionKeyframe(now + duration, start.x + velocityX * duration, start.y + velocityY * duration, angle)
        );

        this.ownerId = owner.id;
        this.endTime = now + duration;
    }

    /**
     * Whether this is a ghost: sent only to those who aren't fooled by it, as it's all that tells them apart.
     * Anyone else has no such field for it, so can't tell it from the ship it copies.
     */
    @view(knowsGhostClientRole) @type('boolean') readonly isSensorGhost = true;

    /** The id of the ship that left it. */
    readonly ownerId: string;

    /** When it vanishes of its own accord. */
    private readonly endTime: number;

    /** Whether the given object takes this for a ship: it does if it's hostile to the faction the ghost is made to look like. Everyone else knows it for a ghost. */
    isTakenForShipBy(viewer: GameObject): boolean {
        return this.world.factionRegistry.areHostile(this, viewer);
    }

    public override tick(deltaTime: number, currentTime: number) {
        super.tick(deltaTime, currentTime);

        if (currentTime >= this.endTime || this.world.objects.get(this.ownerId) === undefined) {
            this.expose();
        }
    }

    /** Make it vanish, as something has found nothing there: the given system, unless it's only that its time is up. Does nothing if it's gone already. */
    expose(finder?: SystemState) {
        if (!this.isInGame) {
            return;
        }

        this.destroy();
        if (finder) {
            (this.world.objects.get(this.ownerId) as Ship | undefined)?.scienceState.ghostFound(finder);
        }
    }
}
