import { entity } from '@colyseus/schema';
import { GameObjectSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import { cullFutureKeyframes, prunePastKeyframes } from 'common-data/features/space/utils/interpolate';
import { GameObject } from './GameObject';
import { MotionKeyframe } from './MotionKeyframe';
import type { World } from './World';

@entity
export abstract class MobileObject extends GameObject {
    constructor(
        gameState: World,
        setup: GameObjectSetupInfo,
        ...motion: MotionKeyframe[]
    ) {
        super(gameState, setup);

        this.motion.push(...motion);
    }

    public override tick(deltaTime: number, currentTime: number) {
        super.tick(deltaTime, currentTime);

        this.updateMotion(currentTime);
    }

    protected updateMotion(currentTime: number) {
        prunePastKeyframes(this.motion, currentTime);
    }

    public setMotion(...keyframes: MotionKeyframe[]) {
        // Remove future keyframes, then add the new keyframes, which should include a "now" keyframe.
        cullFutureKeyframes(this.motion, this.gameState.currentTime);

        this.motion.push(...keyframes);
    }
}
