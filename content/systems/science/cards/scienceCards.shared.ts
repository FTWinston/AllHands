import { defineCards } from 'common-data/content/SharedContent';
import { CardMotionSegmentFacing } from 'common-data/features/cards/types/CardDefinition';
import { ambushDamageIncrease, backlashPowerLoss, effects } from 'content/systems/science/effects/scienceEffects.shared';

/** How long (in ms) the hostile ships that Active Ping reveals this ship to go on knowing where it is. */
export const pingDuration = 10_000;
/** How much longer (in ms) Passive Listen makes Jam last. */
export const passiveListenJamExtension = 4_000;
/** How long (in ms) the ghosts that Sensor Ghost and Ghost Fleet leave last. */
export const sensorGhostDuration = 15_000;

export const cards = defineCards({
    passiveScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 1,
        },
    },
    antiprotonScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 2,
            effectLevel: 25,
            duration: effects.antiprotonResidue.duration / 1000,
        },
        deflectorSubstance: 'Antiproton',
    },
    tetryonScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 2,
            accuracyIncrease: 15,
            duration: effects.tetryonSaturation.duration / 1000,
            scrambleCards: 3,
        },
        deflectorSubstance: 'Tetryon',
    },
    chronitonScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 2,
            duration: effects.chronitonSaturation.duration / 1000,
        },
        deflectorSubstance: 'Chroniton',
    },
    polaronScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 2,
            effectLevel: 1,
            duration: effects.polaronBombardment.duration / 1000,
        },
        deflectorSubstance: 'Polaron',
    },
    invertedPulseScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 3,
        },
        deflectorModifier: 'Inverted',
        deflectorDelivery: 'Pulse',
    },
    coherentBeamScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 3,
        },
        deflectorModifier: 'Coherent',
        deflectorDelivery: 'Beam',
    },
    phasedBurstScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 3,
        },
        deflectorModifier: 'Phased',
        deflectorDelivery: 'Burst',
    },
    phasedPolaronScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 3,
            duration: effects.polaronAccumulation.duration / 1000,
        },
        deflectorModifier: 'Phased',
        deflectorSubstance: 'Polaron',
    },
    coherentTetryonScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 3,
            accuracyIncrease: 30,
            duration: effects.tetryonSaturation.duration / 1000,
        },
        deflectorModifier: 'Coherent',
        deflectorSubstance: 'Tetryon',
    },
    coherentChronitonScan: {
        targetType: 'scan',
        rarity: 'rare',
        system: 'science',
        parameters: {
            cost: 4,
        },
        deflectorModifier: 'Coherent',
        deflectorSubstance: 'Chroniton',
        deflectorDelivery: 'Beam',
    },
    invertedAntiprotonScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 3,
            effectLevel: 15,
            duration: effects.antiprotonResidue.duration / 1000,
        },
        deflectorModifier: 'Inverted',
        deflectorSubstance: 'Antiproton',
    },
    invertedChronitonScan: {
        targetType: 'scan',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 3,
        },
        deflectorModifier: 'Inverted',
        deflectorSubstance: 'Chroniton',
    },
    deepScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 2,
        },
    },
    phasedChronitonScan: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 3,
            delay: effects.chronitonEcho.duration / 1000,
        },
        deflectorModifier: 'Phased',
        deflectorSubstance: 'Chroniton',
    },
    crossReference: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 2,
            extraInsight: 2,
        },
    },
    eureka: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 1,
            insightCost: 3,
            damageBonus: 50,
        },
    },
    predictiveModel: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 1,
            insightCost: 2,
            accuracyReduction: 50,
            duration: effects.predictiveModel.duration / 1000,
        },
    },
    firingSolution: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 1,
            insightCost: 2,
        },
    },
    // A science card that firingSolution puts in tactical's hand, and is played from there on a weapon, as its modifier, making its next shot more accurate.
    firingSolutionShot: {
        targetType: 'weapon',
        system: 'science',
        traits: ['expendable'],
        parameters: {
            cost: 0,
            chargeValue: 2,
            accuracyIncrease: 60,
        },
    },
    plottedCourse: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 1,
            insightCost: 2,
        },
    },
    // A science card that plottedCourse puts in helm's hand, and is played from there.
    plottedCourseManeuver: {
        targetType: 'location',
        system: 'science',
        traits: ['expendable'],
        // Rotate to face the destination first, then move straight to it, fast
        startFacing: CardMotionSegmentFacing.FinalVector,
        endFacing: CardMotionSegmentFacing.FinalVector,
        baseRotationSpeed: 1.25,
        baseSpeed: 1.25,
        parameters: {
            cost: 0,
            evasion: 40,
        },
    },
    activePing: {
        targetType: 'scan',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 3,
            range: 200,
            duration: pingDuration / 1000,
        },
    },
    passiveListen: {
        targetType: 'scan',
        system: 'science',
        parameters: {
            cost: 1,
            jamExtension: passiveListenJamExtension / 1000,
        },
    },
    jam: {
        targetType: 'no-target',
        system: 'science',
        parameters: {
            cost: 2,
            duration: effects.jammed.duration / 1000,
        },
    },
    sensorGhost: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 2,
            duration: sensorGhostDuration / 1000,
        },
    },
    ghostFleet: {
        targetType: 'no-target',
        rarity: 'rare',
        system: 'science',
        parameters: {
            cost: 3,
            duration: sensorGhostDuration / 1000,
        },
    },
    backlash: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 1,
            duration: effects.backlash.duration / 1000,
            powerLoss: backlashPowerLoss,
            powerLossDuration: effects.polaronBombardment.duration / 1000,
        },
    },
    ambush: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 2,
            duration: effects.ambush.duration / 1000,
            damageIncrease: ambushDamageIncrease,
        },
    },
    catalyse: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 2,
            damagePerEffect: 1,
        },
    },
    halfLife: {
        targetType: 'no-target',
        system: 'science',
        parameters: {
            cost: 1,
            duration: effects.halfLife.duration / 1000,
        },
    },
    crossReaction: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 2,
            effectsNeeded: 2,
            duration: effects.crossReaction.duration / 1000,
        },
    },
    saturate: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'science',
        parameters: {
            cost: 2,
            multiplier: 2,
        },
    },
});
