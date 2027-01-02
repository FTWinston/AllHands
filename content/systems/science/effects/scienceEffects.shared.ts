import { defineEffects } from 'common-data/content/SharedContent';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';

/** How long a weak point takes to form, in ms, once a deflector has matched some of what a system is weak to. Everyone can see it coming, but nothing can hit it until it opens. */
export const weakPointFormingDuration = 5_000;

/** How long a weak point then stays open, in ms, unless it's hit or purged first. */
export const weakPointOpenDuration = 20_000;

/** How much more damage an ambushing ship's shots do, in percent, to ships that aren't aiming at it. */
export const ambushDamageIncrease = 50;

/** How much power a system loses when it finds a ghost that has Backlash on it. */
export const backlashPowerLoss = 2;

export const effects = defineEffects({
    antiprotonResidue: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        duration: 12_000,
    },
    chronitonSaturation: {
        category: SystemEffectCategory.Negative,
        usesLevels: false,
        duration: 45_000,
    },
    polaronBombardment: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        duration: 10_000,
    },
    polaronAccumulation: {
        category: SystemEffectCategory.Positive,
        usesLevels: false,
        duration: 10_000,
    },
    tetryonSaturation: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        duration: 12_000,
    },
    reducedCardCost: {
        category: SystemEffectCategory.Positive,
        usesLevels: false,
    },
    // What science has learned from its scans, which some of its cards spend. It's kept until spent, or the encounter ends.
    insight: {
        category: SystemEffectCategory.Positive,
        systems: ['science'],
        usesLevels: true,
        maxLevel: 5,
    },
    // Sits on the helm of a ship whose fire is being predicted. Its level is the percentage points of accuracy that its shots lose.
    predictiveModel: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        duration: 12_000,
    },
    // Sits on a ship's science system: ships hostile to it can't see it, until it fires (see the Jam card).
    jammed: {
        category: SystemEffectCategory.Positive,
        systems: ['science'],
        usesLevels: false,
        duration: 8_000,
    },
    // Sits on a ship's science system: whatever finds one of its sensor ghosts loses power (see the Backlash card).
    backlash: {
        category: SystemEffectCategory.Positive,
        systems: ['science'],
        usesLevels: false,
        duration: 15_000,
    },
    // Sits on a ship's tactical system: its shots do more damage to ships that aren't aiming at it (see the Ambush card).
    ambush: {
        category: SystemEffectCategory.Positive,
        systems: ['tactical'],
        usesLevels: false,
        duration: 6_000,
    },
    // Sits on a ship's helm. Its level is the percentage of speed that maneuvers started under it lose.
    gravitonDrag: {
        category: SystemEffectCategory.Negative,
        usesLevels: true,
        maxLevel: 75,
        duration: 10_000,
    },
    // Left by Phased Chroniton Scan. When it runs its time, every particle effect on the same system starts its time over. Cut short, it does nothing.
    chronitonEcho: {
        category: SystemEffectCategory.Negative,
        usesLevels: false,
        duration: 5_000,
    },
    // Stops the time running down on the particle effects that are on the same system.
    halfLife: {
        category: SystemEffectCategory.Negative,
        usesLevels: false,
        duration: 30_000,
        tickInterval: 250,
    },
    // Takes away all of a system's power.
    crossReaction: {
        category: SystemEffectCategory.Negative,
        usesLevels: false,
        duration: 8_000,
    },
    // A weak point that a deflector is opening on the system (see `Ship.startWeakPoint`). It opens when this runs its time, but not if it's cut short. Its level is the bonus it will have.
    weakPointForming: {
        category: SystemEffectCategory.Negative,
        systems: ['helm', 'science', 'tactical', 'engineer'],
        // It's in the system whose weakness is opening it.
        untransferable: true,
        usesLevels: true,
        maxLevel: 100,
        duration: weakPointFormingDuration,
    },
    // A weak point that's open on the system. Its level is the percentage more damage that the next shot to hit it does, which closes it.
    weakPoint: {
        category: SystemEffectCategory.Negative,
        systems: ['helm', 'science', 'tactical', 'engineer'],
        // It's in the system whose weakness opened it.
        untransferable: true,
        usesLevels: true,
        maxLevel: 100,
        duration: weakPointOpenDuration,
    },
    // Left by an Inverted Antiproton deflector, the opposite of Antiproton Residue. Its level is the percentage of damage that the system no longer takes.
    antiprotonShielding: {
        category: SystemEffectCategory.Positive,
        usesLevels: true,
        maxLevel: 75,
        duration: 15_000,
    },
    // Left by an Inverted Tetryon deflector, the opposite of Tetryon Saturation. Its level is the percentage points of chance to hit that attacks on the system lose.
    tetryonScattering: {
        category: SystemEffectCategory.Positive,
        usesLevels: true,
        duration: 15_000,
    },
    // Left by an Inverted Chroniton deflector, the opposite of Chroniton Saturation: every other scheduled draw brings an extra card.
    chronitonAcceleration: {
        category: SystemEffectCategory.Positive,
        usesLevels: false,
        duration: 30_000,
    },
    // Left by an Inverted Polaron deflector, the opposite of Polaron Bombardment. Its level is the power that it adds to the system.
    polaronCharge: {
        category: SystemEffectCategory.Positive,
        usesLevels: true,
        duration: 10_000,
    },
    // Sits on a ship's helm, left by an Inverted Graviton deflector, the opposite of Graviton Drag. Its level is the percentage of speed that maneuvers started under it gain.
    gravitonLift: {
        category: SystemEffectCategory.Positive,
        usesLevels: true,
        maxLevel: 75,
        duration: 15_000,
    },
});

/** The effects that scan cards and the deflector leave on the systems of the ships they hit, which the Catalyst cards work with. */
export const particleEffects = [
    'antiprotonResidue',
    'tetryonSaturation',
    'chronitonSaturation',
    'polaronBombardment',
    'gravitonDrag',
    'chronitonEcho',
] as const satisfies readonly (keyof typeof effects)[];

export type ParticleEffect = typeof particleEffects[number];
