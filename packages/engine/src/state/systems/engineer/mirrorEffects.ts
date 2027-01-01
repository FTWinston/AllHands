import { ArraySchema } from '@colyseus/schema';
import { CooldownState } from 'src/state/CooldownState';
import { SystemEffect } from './SystemEffect';

/**
 * Update `target` to hold copies of the effects in `source`, of which a system only ever has one of each type.
 * Existing copies are kept and updated in place, so that only actual changes are synced to clients. New ones go on the end, as they do on the system itself.
 */
export function mirrorEffects(source: ArraySchema<SystemEffect>, target: ArraySchema<SystemEffect>) {
    // Going backwards keeps the remaining indexes valid.
    for (let i = target.length - 1; i >= 0; i--) {
        if (!source.some(effect => effect.type === target[i].type)) {
            target.splice(i, 1);
        }
    }

    for (const effect of source) {
        const copy = target.find(({ type }) => type === effect.type);
        if (!copy) {
            target.push(new SystemEffect(effect.type, copyProgress(effect.progress), effect.level));
            continue;
        }

        copy.level = effect.level;
        if (copy.progress?.startTime !== effect.progress?.startTime || copy.progress?.endTime !== effect.progress?.endTime) {
            copy.progress = copyProgress(effect.progress);
        }
    }
}

function copyProgress(progress: CooldownState | null) {
    return progress && new CooldownState(progress.startTime, progress.endTime);
}
