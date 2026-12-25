import { defineCards } from 'common-data/content/SharedContent';
import { CardMotionSegmentFacing } from 'common-data/features/cards/types/CardDefinition';
import { evasivePatternDuration } from 'common-data/features/cards/utils/evasivePatterns';
import { lockOnDuration, overdriveDuration, overdriveFlux, overdriveMomentum } from 'content/systems/helm/effects/helmEffects.shared';

/** How much harder to hit a ship flying one of the evasive maneuver patterns is, and how much less accurate its own weapons are, in percentage points. */
const evasivePatternEvasion = 40;
const evasivePatternAccuracyLoss = 25;

/**
 * What each Work the Angle option has. duration: how long the ship keeps off that side of the target ship, in seconds; range: how far off it, in units;
 * accuracy: percentage points added to the accuracy of the ship's own weapons against systems on that side, while within arc degrees of straight out from it.
 */
const workTheAngleParameters = { cost: 2, evasion: 10, duration: 8, range: 4, accuracy: 15, arc: 45 };

export const cards = defineCards({
    slowAndSteady: {
        targetType: 'location',
        system: 'helm',
        traits: ['primary'],
        // Get under way slowly the way the ship faces, without turning on the spot, coming round onto the target as it goes, then fly straight to it
        path: { shape: 'getUnderway', startSpeed: 0.15, accelerationTime: 2 },
        baseRotationSpeed: 0.68,
        baseSpeed: 0.68,
        parameters: { cost: 1, evasion: 0 },
    },
    backAway: {
        targetType: 'location',
        system: 'helm',
        // Rotate to face away from target, then reverse towards it
        startFacing: CardMotionSegmentFacing.FinalVector,
        startFacingOffset: Math.PI,
        endFacing: CardMotionSegmentFacing.FinalVector,
        endFacingOffset: Math.PI,
        baseRotationSpeed: 0.75,
        baseSpeed: 0.5,
        parameters: { cost: 2, evasion: 0 },
    },
    zigZag: {
        targetType: 'location',
        system: 'helm',
        // Rotate to face target first, then zig-zag towards it, facing it the whole way
        startFacing: CardMotionSegmentFacing.FinalVector,
        endFacing: CardMotionSegmentFacing.FinalVector,
        baseRotationSpeed: 1.25,
        // Fast along the weave, as the path is longer than the distance it covers
        baseSpeed: 1.6,
        // Fixed legs and width, so a longer move has more legs rather than a wider path. Long, shallow legs, so the weave is gentle.
        path: { shape: 'zigZag', legLength: 2.6, width: 1.8 },
        minDistance: 5,
        parameters: { cost: 2, evasion: 25 },
    },
    sharpTurn: {
        targetType: 'location',
        system: 'helm',
        // Carry straight on the way the ship faces, without turning on the spot first, then turn hard onto the target and fly straight to it
        path: { shape: 'sharpTurn', lead: 5, radius: 0.75 },
        baseRotationSpeed: 1.25,
        baseSpeed: 1.5,
        minDistance: 3,
        parameters: { cost: 2, evasion: 20 },
    },
    strafe: {
        targetType: 'location',
        system: 'helm',
        // Don't rotate before moving, keep current heading throughout
        baseRotationSpeed: 0.9,
        baseSpeed: 0.36,
        maxDistance: 6,
        parameters: { cost: 1, evasion: 15 },
    },
    sweep: {
        targetType: 'choice',
        system: 'helm',
        cards: ['sweepLeft', 'sweepRight'],
        // The same as its options have: the evasion of a maneuver is read from the card that was played, which is this one
        parameters: { cost: 2, evasion: 20 },
    },
    sweepLeft: {
        targetType: 'location',
        system: 'helm',
        // Curves anticlockwise, bulging out to the right of the line to the target: an even curve, as far off the line at the end as at the start.
        // Over the last part of the route (the fraction given) the ship swings round to finish facing the closest hostile ship, if there is one, without changing the route itself.
        path: { shape: 'sweep', turn: 'left', startOffset: 50 * Math.PI / 180, turnAngle: 100 * Math.PI / 180, turnFraction: 1, faceHostileFraction: 0.3 },
        baseRotationSpeed: 1,
        baseSpeed: 1,
        parameters: { cost: 2, evasion: 20 },
    },
    sweepRight: {
        targetType: 'location',
        system: 'helm',
        // Curves clockwise, bulging out to the left of the line to the target: an even curve, as far off the line at the end as at the start.
        // Over the last part of the route (the fraction given) the ship swings round to finish facing the closest hostile ship, if there is one, without changing the route itself.
        path: { shape: 'sweep', turn: 'right', startOffset: 50 * Math.PI / 180, turnAngle: 100 * Math.PI / 180, turnFraction: 1, faceHostileFraction: 0.3 },
        baseRotationSpeed: 1,
        baseSpeed: 1,
        parameters: { cost: 2, evasion: 20 },
    },
    pivot: {
        targetType: 'location',
        system: 'helm',
        // Turn on the spot to face the target, no movement, twice as fast as anything else turns
        startFacing: CardMotionSegmentFacing.FinalVector,
        baseRotationSpeed: 1.8,
        baseSpeed: 0,
        parameters: { cost: 1, evasion: 0 },
    },
    burn: {
        targetType: 'location',
        system: 'helm',
        // Rotate to face target first, then move straight towards it, fast
        startFacing: CardMotionSegmentFacing.FinalVector,
        endFacing: CardMotionSegmentFacing.FinalVector,
        baseRotationSpeed: 1,
        baseSpeed: 1.5,
        minDistance: 6,
        // momentum: the levels of Momentum gained by playing it
        parameters: { cost: 2, evasion: 10, momentum: 2 },
    },
    thrusterKick: {
        targetType: 'location',
        system: 'helm',
        // A quick hop to a point ahead of the ship, or well off to one side, turning as it goes rather than on the spot first
        startFacing: CardMotionSegmentFacing.FinalVector,
        endFacing: CardMotionSegmentFacing.FinalVector,
        turnWhileMoving: Math.PI / 3,
        maxBearing: Math.PI / 3,
        baseRotationSpeed: 1.35,
        baseSpeed: 2.25,
        minDistance: 4,
        maxDistance: 8,
        // momentum: the levels of Momentum gained by playing it
        parameters: { cost: 1, evasion: 10, momentum: 1 },
    },
    punchIt: {
        targetType: 'location',
        rarity: 'uncommon',
        system: 'helm',
        // Race straight to a target ahead of the ship, turning as it goes rather than on the spot first
        startFacing: CardMotionSegmentFacing.FinalVector,
        endFacing: CardMotionSegmentFacing.FinalVector,
        turnWhileMoving: Math.PI / 4,
        maxBearing: Math.PI / 4,
        baseRotationSpeed: 1.5,
        baseSpeed: 2,
        minDistance: 3,
        // speedPerMomentum: percentage of extra speed for each level of Momentum held; evasionPerMomentum: extra evasion for each level.
        // It spends all the Momentum, drawing a card for each level spent.
        parameters: { cost: 2, evasion: 10, speedPerMomentum: 25, evasionPerMomentum: 8 },
    },
    overdrive: {
        targetType: 'no-target',
        rarity: 'rare',
        system: 'helm',
        // Not a maneuver: the engines are pushed past their limit for a while (see the overdrive effect).
        // duration: how long it lasts, in seconds; momentum: the extra levels of Momentum, and flux: the levels of Flux on the helm system, from each maneuver started meanwhile
        parameters: { cost: 1, duration: overdriveDuration / 1000, momentum: overdriveMomentum, flux: overdriveFlux },
    },
    // Juke's path is in common-data (`momentumManeuvers`), so that the helm can preview it
    juke: {
        targetType: 'no-target',
        system: 'helm',
        // momentumCost: the levels of Momentum it spends, without which it can't be played; distance: how far the ship steps sideways
        parameters: { cost: 1, evasion: 40, momentumCost: 2, distance: 1.5 },
    },
    // Snap Roll's path is in common-data (`momentumManeuvers`), so that the helm can preview it
    snapRoll: {
        targetType: 'no-target',
        system: 'helm',
        // Can only be played while another maneuver is being flown, which it cuts short, counting as that one ending. The ship flips round to face back the way it's going.
        // distance: how far the ship slides on as it flips, at most, in units; momentum: the levels of Momentum gained by playing it, as following on from the maneuver it cuts short would
        parameters: { cost: 1, evasion: 35, distance: 2, momentum: 1 },
    },
    drift: {
        targetType: 'location',
        rarity: 'uncommon',
        system: 'helm',
        // The path isn't made from these: it slides the way the ship is already going (see `calculateDriftPath`), so neither speed nor rotation applies.
        baseRotationSpeed: 0,
        baseSpeed: 0,
        // minMomentum: the levels of Momentum it needs, to be played; distancePerMomentum: how far the ship slides for each level of Momentum it spends; evasionPerMomentum: extra evasion, while it does, for each level spent
        parameters: { cost: 2, evasion: 0, minMomentum: 1, distancePerMomentum: 1.5, evasionPerMomentum: 8 },
    },
    evasiveManeuvers: {
        targetType: 'choice',
        rarity: 'common',
        system: 'helm',
        cards: ['patternAlpha', 'patternBeta', 'patternGamma'],
        // The same as its options have: the evasion of a maneuver is read from the card that was played, which is this one, and its text gives the rest
        parameters: { cost: 2, evasion: evasivePatternEvasion, accuracyLoss: evasivePatternAccuracyLoss, duration: evasivePatternDuration / 1000 },
    },
    // Each pattern's path is in common-data (`calculatePatternPath`), so that the helm can preview it
    patternAlpha: {
        targetType: 'no-target',
        system: 'helm',
        // accuracyLoss: percentage points taken off the accuracy of the ship's own weapons; duration: how long the pattern takes, in seconds
        parameters: { cost: 2, evasion: evasivePatternEvasion, accuracyLoss: evasivePatternAccuracyLoss, duration: evasivePatternDuration / 1000 },
    },
    patternBeta: {
        targetType: 'no-target',
        system: 'helm',
        parameters: { cost: 2, evasion: evasivePatternEvasion, accuracyLoss: evasivePatternAccuracyLoss, duration: evasivePatternDuration / 1000 },
    },
    patternGamma: {
        targetType: 'no-target',
        system: 'helm',
        parameters: { cost: 2, evasion: evasivePatternEvasion, accuracyLoss: evasivePatternAccuracyLoss, duration: evasivePatternDuration / 1000 },
    },
    broadside: {
        targetType: 'location',
        system: 'helm',
        // Turn to face the target (finishing the turn on the move), then turn side-on towards the closest hostile ship half way along, and straighten up again
        path: { shape: 'broadside' },
        turnWhileMoving: 35 * Math.PI / 180,
        baseRotationSpeed: 0.9,
        baseSpeed: 0.9,
        parameters: { cost: 1, evasion: 0 },
    },
    slingshot: {
        targetType: 'location',
        rarity: 'uncommon',
        system: 'helm',
        // Fly at the closest hostile ship, swing round its far side, and out to the target. Can't be played with no hostile ship about.
        path: { shape: 'slingshot', radius: 2 },
        turnWhileMoving: 35 * Math.PI / 180,
        baseRotationSpeed: 1.25,
        baseSpeed: 1.75,
        // momentum: the levels of Momentum gained by playing it
        parameters: { cost: 3, evasion: 30, momentum: 2 },
    },
    lockOn: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        system: 'helm',
        // accuracy: percentage points added to the accuracy of the ship's own weapons; duration: how long the ship holds still, turning to face the target ship, in seconds
        parameters: { cost: 2, evasion: 0, accuracy: 20, duration: lockOnDuration / 1000 },
    },
    standOff: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        system: 'helm',
        // duration: how long the ship keeps its distance, in seconds; range: how far from the target ship it keeps, at least, in units. It keeps the range it starts at, if that's further.
        parameters: { cost: 2, evasion: 5, duration: 9, range: 8 },
    },
    holdFast: {
        targetType: 'no-target',
        rarity: 'uncommon',
        system: 'helm',
        // Not a maneuver: it can only be played while a Gun Platform maneuver is flown, and doesn't replace it (see `getHelmCardProblem`).
        // duration: how much longer the maneuver lasts, in seconds, the ship holding still where it is if it was flying somewhere; accuracy: percentage points added to the accuracy of the ship's own weapons until it ends
        parameters: { cost: 1, duration: 6, accuracy: 10 },
    },
    whipRound: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        rarity: 'uncommon',
        system: 'helm',
        // minMomentum: the levels of Momentum it needs, to be played, and spends all of; baseDuration: how long the ship holds still with its nose on the target ship once round onto it, in seconds,
        // and durationPerMomentum: how much longer for each level spent; accuracyPerMomentum: percentage points added to the accuracy of the ship's own weapons, for each level spent
        parameters: { cost: 2, evasion: 0, minMomentum: 1, baseDuration: 2, durationPerMomentum: 1, accuracyPerMomentum: 5 },
    },
    orbit: {
        targetType: 'ship',
        system: 'helm',
        // duration: how long the ship circles the target ship, in seconds; radius: how far from it it circles, in units; speed: how fast it goes round, in units a second;
        // momentum: the levels of Momentum gained after every momentumInterval seconds of it
        parameters: { cost: 2, evasion: 15, duration: 20, radius: 7, speed: 1.5, momentum: 1, momentumInterval: 4 },
    },
    circleStrafe: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        rarity: 'rare',
        system: 'helm',
        // duration: how long the ship circles the target ship, facing it all the while, in seconds; radius: how far from it it circles, in units; speed: how fast it goes round, in units a second
        parameters: { cost: 5, evasion: 15, duration: 14, radius: 6, speed: 1.4 },
    },
    interpose: {
        targetType: 'ship',
        targetRelationship: 'friendly',
        rarity: 'uncommon',
        system: 'helm',
        // Only the encounters with a friendly ship to cover deal it, as it's no use anywhere else.
        encounterOnly: true,
        // duration: how long the ship holds its place between the target ship and the hostile ship closest to it, in seconds
        parameters: { cost: 2, evasion: 0, duration: 8 },
    },
    shadow: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        rarity: 'uncommon',
        system: 'helm',
        // duration: how long the ship keeps to the target ship's rear arc, in seconds; rearArc: how many degrees either side of straight behind the target that arc reaches
        parameters: { cost: 2, evasion: 10, duration: 8, rearArc: 60 },
    },
    workTheAngle: {
        targetType: 'choice',
        rarity: 'uncommon',
        system: 'helm',
        cards: ['workTheAngleBow', 'workTheAnglePort', 'workTheAngleStarboard'],
        // The same as its options have: the evasion of a maneuver is read from the card that was played, which is this one
        parameters: { cost: 2, evasion: 10 },
    },
    // Each keeps off one side of the target ship (which side is in the engine), so tactical can get at the systems on that side. Shadow covers its stern.
    workTheAngleBow: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        system: 'helm',
        parameters: workTheAngleParameters,
    },
    workTheAnglePort: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        system: 'helm',
        parameters: workTheAngleParameters,
    },
    workTheAngleStarboard: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        system: 'helm',
        parameters: workTheAngleParameters,
    },
    pirouette: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        rarity: 'rare',
        system: 'helm',
        // momentumCost: the levels of Momentum it spends, without which it can't be played; radius: how close round the target ship it goes, in units
        parameters: { cost: 2, evasion: 30, momentumCost: 3, radius: 2 },
    },
    attackRun: {
        targetType: 'ship',
        targetRelationship: 'hostile',
        rarity: 'uncommon',
        system: 'helm',
        // duration: how long the maneuver lasts, in seconds; power: how much extra power tactical has while it does; passDistance: how far beside the target ship it passes, and behind it it ends, in units
        parameters: { cost: 3, evasion: 15, duration: 8, power: 1, passDistance: 2.5 },
    },
    warpAway: {
        targetType: 'no-target',
        system: 'helm',
        traits: ['priority'],
        parameters: { cost: 0 },
    },
});
