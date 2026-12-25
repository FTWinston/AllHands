import { Schema, type } from '@colyseus/schema';
import { WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { CooldownState } from '../CooldownState';

/** A copy of what there is to know about a weak point on a ship's system, for one of the places that shows it (see `Ship.getWeakPoint`). */
export class WeakPointState extends Schema implements WeakPointInfo {
    constructor({ damageBonus, isOpen, progress }: WeakPointInfo) {
        super();
        this.damageBonus = damageBonus;
        this.isOpen = isOpen;
        this.progress = progress && new CooldownState(progress.startTime, progress.endTime);
    }

    @type('uint8') damageBonus: number;
    @type('boolean') isOpen: boolean;
    @type(CooldownState) progress: CooldownState | null;
}
