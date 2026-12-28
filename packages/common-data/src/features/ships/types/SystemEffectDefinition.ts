import { Cooldown } from 'src/types/Cooldown';
import { SystemEffectType } from '../utils/systemEffectDefinitions';
import { ShipSystem } from './ShipSystem';

export interface SystemEffectDefinition {
    category: SystemEffectCategory;
    /** The only systems that can have this effect. Any other refuses it, and it can't be moved there. Any system can have it if this isn't given. */
    systems?: readonly ShipSystem[];
    /** Whether no card can remove this effect, move it to another system, or restart its timer, as with one that does its worst when it's removed. It still runs out. */
    unremovable?: boolean;
    /** Whether no card can move or copy this effect to another system, as with one that does something when it's removed, or that only makes sense where it is. One that's `unremovable` can't be either way. */
    untransferable?: boolean;
    duration?: number;
    usesLevels: boolean;
    maxLevel?: number;
    tickInterval?: number;
}

export enum SystemEffectCategory {
    Negative = -1,
    Neutral = 0,
    Positive = 1,
}

export type SystemEffectInstance = {
    type: SystemEffectType;
    progress: Cooldown | null;
    level?: number;
};
