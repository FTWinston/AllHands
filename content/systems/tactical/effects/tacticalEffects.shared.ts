import { defineEffects } from 'common-data/content/SharedContent';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';

/** How long a flare burns, once the Flare card is played. */
export const flareDuration = 8000;

/** How long weapons are held, once the Hold Fire card is played. */
export const holdFireDuration = 6000;

/** The levels of Lock gained when Hold Fire ends. */
export const holdFireLockGain = 2;

/** How long a called shot can be taken for, once the Called Shot card is played. */
export const calledShotDuration = 10000;

/** How long Paint Target lasts, once played. */
export const paintTargetDuration = 12000;

/** How often Paint Target gains Lock on the painted ship, while it's in a weapon's arc and range. */
export const paintTargetInterval = 3000;

/** The levels of Lock that Paint Target gains each time. */
export const paintTargetLockGain = 1;

/** The percentage points of accuracy that sustained fire gives every weapon (see the Sustained Fire card). */
export const sustainedFireAccuracy = 20;

/** How long sustained fire lasts after the last shot. */
export const sustainedFireDuration = 30000;

/** How much slower a ship's maneuvers are while it's held in a tractor beam, in percent (see the Tractor Beam card). */
export const restrainedSlowdown = 60;

export const effects = defineEffects({
    /** On a ship's tactical system: a flare it launched is burning. It does nothing itself: an encounter decides what that's worth. */
    flareBurning: {
        category: SystemEffectCategory.Neutral,
        systems: ['tactical'],
        usesLevels: false,
        duration: flareDuration,
    },
    /** On a ship's tactical system: its weapons can't fire (see the Hold Fire card). Lock doesn't fade meanwhile, and when it runs out, more is gained on the ship that was tactical's target. */
    holdingFire: {
        category: SystemEffectCategory.Neutral,
        systems: ['tactical'],
        usesLevels: false,
        duration: holdFireDuration,
    },
    /** On a ship's tactical system: every crew system of the locked ship can be aimed at, from any side of it, until the next shot at it (see the Called Shot card). */
    calledShot: {
        category: SystemEffectCategory.Positive,
        systems: ['tactical'],
        usesLevels: false,
        duration: calledShotDuration,
    },
    /**
     * On a ship's tactical system: it's painting another ship (see `TacticalState.paintTargetId`). Each time it ticks, it gains Lock on that ship,
     * if it's within the arc and range of one of its weapons just then.
     */
    paintingTarget: {
        category: SystemEffectCategory.Positive,
        systems: ['tactical'],
        usesLevels: false,
        duration: paintTargetDuration,
        tickInterval: paintTargetInterval,
    },
    /**
     * On a ship's tactical system: every weapon is more accurate, for as long as it keeps firing (see the Sustained Fire card).
     * Every shot, from any weapon, starts its time over.
     */
    sustainedFire: {
        category: SystemEffectCategory.Positive,
        systems: ['tactical'],
        usesLevels: false,
        duration: sustainedFireDuration,
    },
    /** On a ship's tactical system: Lock held against one other ship (see `TacticalState.lockTargetId`). Each level makes every shot at that ship more accurate. */
    lock: {
        category: SystemEffectCategory.Positive,
        systems: ['tactical'],
        usesLevels: true,
        maxLevel: 5,
    },
    /**
     * On the helm of a ship held in another's tractor beam. Its level is the percentage of speed that maneuvers started under it lose.
     * It lasts for as long as the Tractor Beam weapon holding the ship stays active, unless the ships get too far apart first,
     * or the held ship starts a maneuver with more power at its helm, plus its Momentum, than the holder has at its tactical, which breaks it.
     */
    restrained: {
        category: SystemEffectCategory.Negative,
        systems: ['helm'],
        usesLevels: true,
        tickInterval: 250,
    },
    /**
     * On the helm of a ship holding another in its tractor beam. Its level is the percentage of speed that its own maneuvers lose, as it's towing.
     * It lasts for as long as its Tractor Beam weapon stays active, unless the ships get too far apart first.
     */
    tractorBeamEngaged: {
        category: SystemEffectCategory.Neutral,
        systems: ['helm'],
        usesLevels: true,
        tickInterval: 250,
    },
});
