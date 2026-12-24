import { SystemEffectDefinition } from 'common-data/features/ships/types/SystemEffectDefinition';
import { EngineerSystemTile } from 'src/state/systems/engineer/EngineerSystemTile';

/**
 * Why an effect is being removed, which can change what it does as it goes:
 * - expired: it ran its time, or was taken off in the ordinary way.
 * - early: something cut it short, such as a purge or a reset.
 * - cleared: it's only to be undone, as when every effect is swept away together, at the end of an encounter or on a full repair, or when it's moved to another system.
 */
export type EffectRemoval = 'expired' | 'early' | 'cleared';

export type SystemEffectFunctionality = {
    /** Returns false if the effect isn't added after all. A system that can't have it (see `SystemEffectDefinition.systems`) is never given it, so this doesn't have to check. */
    apply: (system: EngineerSystemTile, level: number) => boolean;
    /** Undoes whatever the effect did. What else it does can depend on why it's going (see `EffectRemoval`). */
    remove: (system: EngineerSystemTile, removal: EffectRemoval, level: number) => void;
    onLevelChanged?: (system: EngineerSystemTile, newLevel: number, oldLevel: number) => void;
    tick?: (system: EngineerSystemTile, level: number) => void;
};

export type EngineSystemEffectDefinition = SystemEffectFunctionality & SystemEffectDefinition;
