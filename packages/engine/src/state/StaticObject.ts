import { GameObjectSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import { Position } from 'common-data/features/space/types/Position';
import { GameObject } from './GameObject';
import { MotionKeyframe } from './MotionKeyframe';
import type { World } from './World';

export abstract class StaticObject extends GameObject {
    constructor(
        world: World,
        setup: GameObjectSetupInfo,
        position: Position
    ) {
        super(world, setup);

        this.motion.push(new MotionKeyframe(0, position.x, position.y, position.angle));
    }
}
