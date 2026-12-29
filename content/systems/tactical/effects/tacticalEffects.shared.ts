import { defineEffects } from 'common-data/content/SharedContent';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';

/** How long a flare burns, once the Flare card is played. */
export const flareDuration = 8000;

/** How long weapons are held, once the Hold Fire card is played. */
export const holdFireDuration = 6000;

/** The levels of Lock gained on the locked ship when Hold Fire ends. */
export const holdFireLockGain = 2;

/** How long a called shot can be taken for, once the Called Shot card is played. */
export const calledShotDuration = 10000;

/** How long Paint Target lasts, once played. */
export const paintTargetDuration = 12000;

/** How often Paint Target gains a level of Lock on the painted ship, while helm is holding steady. */
export const paintTargetInterval = 3000;

/** The percentage points of accuracy that each level of steady aim gives every weapon (see the Steady Fire card). */
export const steadyAimAccuracy = 10;

/** The most levels of steady aim there can be. */
export const steadyAimMaxLevel = 2;

/** How long steady aim lasts after the last shot. */
export const steadyAimDuration = 30000;

export const effects = defineEffects({
    /** On a ship's tactical system: a flare it launched is burning. It does nothing itself: an encounter decides what that's worth. */
    flareBurning: {
        category: SystemEffectCategory.Neutral,
        systems: ['tactical'],
        usesLevels: false,
        duration: flareDuration,
    },
    /** On a ship's tactical system: its weapons can't fire (see the Hold Fire card). When it runs out, Lock is gained on the ship that was locked. */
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
     * On a ship's tactical system: it's painting another ship (see `TacticalState.paintTargetId`). Each time it ticks, it gains a level of Lock on that ship,
     * if the helm is flying a Gun Platform maneuver (holding steady) just then.
     */
    paintingTarget: {
        category: SystemEffectCategory.Positive,
        systems: ['tactical'],
        usesLevels: false,
        duration: paintTargetDuration,
        tickInterval: paintTargetInterval,
    },
    /**
     * On a ship's tactical system: its weapons are getting steadier as they fire (see the Steady Fire card). Each level makes every weapon more accurate.
     * Every shot, from any weapon, adds a level and starts its time over.
     */
    steadyAim: {
        category: SystemEffectCategory.Positive,
        systems: ['tactical'],
        usesLevels: true,
        maxLevel: steadyAimMaxLevel,
        duration: steadyAimDuration,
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
    heldByTractorBeam: {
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
