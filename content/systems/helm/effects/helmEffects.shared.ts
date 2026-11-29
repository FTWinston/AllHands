import { defineEffects } from 'common-data/content/SharedContent';
import { evasivePatternDuration } from 'common-data/features/cards/utils/evasivePatterns';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';

/** The most Momentum a helm can hold. */
export const maxMomentum = 5;

/** How much faster each level of Momentum makes every maneuver, as a percentage of its speed. */
export const momentumSpeedPerLevel = 10;

/** How much harder to hit each level of Momentum makes the ship, in evasion percentage points. */
export const momentumEvasionPerLevel = 3;

/** How soon after one maneuver ends the next has to start, in milliseconds, to add a level of Momentum. */
export const momentumWindow = 2000;

/** How long a ship has to sit still before it loses a level of Momentum, and then for each further level, in milliseconds. */
export const momentumDecayInterval = 3000;

/** How long each posture is held for, in milliseconds. */
export const lockOnDuration = 8_000;
export const evasivePatternDuration = 5_000;

/** How long Overdrive lasts, in milliseconds, and the extra levels of Momentum, and the levels of Flux on the helm system, that each maneuver started while it does brings. */
export const overdriveDuration = 15_000;
export const overdriveMomentum = 1;
export const overdriveFlux = 1;

export const effects = defineEffects({
    /**
     * On the helm: built by flying one maneuver straight after another, and by cards that add to it. Each level speeds every maneuver up, and makes the ship harder to hit.
     * A level is lost each time the ship is hit, and one more each time it has sat still for a while (see `HelmState`). Cards that spend it draw a card.
     */
    momentum: {
        category: SystemEffectCategory.Positive,
        usesLevels: true,
        maxLevel: maxMomentum,
    },
    /**
     * On the helm: the ship is holding steady (see the Lock On, Bring About and Hold Fast cards), so its own weapons hit more often. Its level is the accuracy it adds, in percentage points.
     * It has no duration of its own, as the maneuver that causes it can be made longer: that card removes it when the maneuver ends, however it ends.
     */
    holdingSteady: {
        category: SystemEffectCategory.Positive,
        usesLevels: true,
        maxLevel: 100,
    },
    /** On the helm: the ship is jinking (see the Evasive Maneuvers card), so its own weapons hit less often. Its level is the accuracy it takes away, in percentage points. */
    jinking: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        maxLevel: 100,
        duration: evasivePatternDuration,
    },
    /**
     * On the helm: the ship is shadowing another (see the Shadow card). While it's within that ship's rear arc, the ship's own weapons ignore its evasion.
     * Shadow adds it when the maneuver starts and removes it when that ends, however it ends.
     */
    shadowing: {
        category: SystemEffectCategory.Positive,
        usesLevels: false,
    },
    /**
     * On the helm: the ship is working one side of another (see the Work the Angle cards). While it's off that side, the ship's own weapons are more accurate against the systems there.
     * The card adds it when the maneuver starts and removes it when that ends, however it ends.
     */
    workingTheAngle: {
        category: SystemEffectCategory.Positive,
        usesLevels: false,
    },
    /**
     * On the tactical system: the ship is on an attack run (see the Attack Run card), so tactical has more power. Its level is how much more.
     * Helm adds it when the maneuver starts and removes it when that ends, however it ends.
     */
    attackRun: {
        category: SystemEffectCategory.Positive,
        usesLevels: true,
        maxLevel: 3,
    },
    /**
     * On the helm of a ship that another is interposing for (see the Interpose card): hostile shots at it can be taken by that ship instead, if it's in the way.
     * Which ship that is lives in the engine (see `getInterposer`). Helm adds it when the maneuver starts and removes it when that ends, however it ends.
     */
    screened: {
        category: SystemEffectCategory.Positive,
        usesLevels: false,
    },
    /** On the helm: the engines are pushed past their limit (see the Overdrive card), so each maneuver started adds Momentum, and Flux on the helm. */
    overdrive: {
        category: SystemEffectCategory.Positive,
        usesLevels: false,
        duration: overdriveDuration,
    },
});

/** How close to the line of fire an interposing ship has to be to take a shot meant for the ship it's protecting, in units. */
export const interposeBlockRadius = 1.5;
