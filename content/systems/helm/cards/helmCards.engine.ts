import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { calculateDriftPath } from 'common-data/features/cards/utils/calculateDriftPath';
import { calculatePatternPath, evasivePatternDuration, type EvasivePatternType } from 'common-data/features/cards/utils/evasivePatterns';
import { calculateJukePath, calculateSnapRollPath, getSideAwayFrom, jukeDuration, snapRollDuration } from 'common-data/features/cards/utils/momentumManeuvers';
import { getSideDirection, SystemSide } from 'common-data/features/ships/types/SystemSide';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { clampAngle, determineAngle, distanceSq } from 'common-data/features/space/utils/vectors';
import { screenShip, unscreenShip } from 'content/systems/helm/effects/helmEffects.engine';
import { choiceEvaluator } from 'engine/ai/evaluators';
import { locationCardEvaluator } from 'engine/ai/evaluators/helm';
import { applyMotionCard } from 'engine/cards/applyMotionCard';
import { LocationTargetCardFunctionality, NoTargetCardFunctionality, ShipTargetCardFunctionality } from 'engine/cards/EngineCardDefinition';
import { defineEngineCards } from 'engine/content/EngineContent';
import { CardCooldownState } from 'engine/state/CardCooldownState';
import { CardState } from 'engine/state/CardState';
import { GameObject } from 'engine/state/GameObject';
import { MotionKeyframe } from 'engine/state/MotionKeyframe';
import { SensorGhost } from 'engine/state/SensorGhost';
import { Ship } from 'engine/state/Ship';
import { cards as sharedCards } from './helmCards.shared';
import type { World } from 'engine/state/World';

/** How far ahead a locked-on ship plans its turning each time, in milliseconds per keyframe, and how many keyframes ahead it plans. It plans again after each step. */
const lockOnStepDuration = 250;
const lockOnStepsAhead = 3;

/** How fast a locked-on ship turns, in radians per millisecond: 180 degrees in 4 seconds, as fast as Pivot turns. */
const lockOnTurnRate = Math.PI / 4000;

/** How fast a ship coming about turns onto its target, in radians per millisecond: a rotation speed of 3, where 1 is 180 degrees in 4 seconds. Faster than Pivot. */
const whipRoundTurnRate = 3 * Math.PI / 4000;

/** How fast a ship can move to keep its station relative to another ship, in units per second: as fast as Burn flies. */
const stationMaxSpeed = 1.5;

/**
 * How fast a pirouetting ship flies, in units per second, and turns, in radians per millisecond (fast enough to keep facing its target as it goes round it),
 * how close to the circle round its target it has to get before it starts round, in units, and how long it holds still on the far side, in milliseconds.
 */
const pirouetteSpeed = 2.5;
const pirouetteTurnRate = Math.PI / 1000;
const pirouetteTolerance = 0.3;
const pirouetteHoldTime = 500;

/** How close to the point alongside its target an attack run has to get before it goes on round behind it, in units. */
const attackRunPassTolerance = 0.75;

/** How far from the ship it's protecting an interposing ship sits, at most, in units. */
const interposeDistance = 3;

/** How far behind its target a shadowing ship stays, in units. */
const shadowDistance = 2.5;

/** How far ahead of now to look, in milliseconds, to tell which way a ship is going and how fast. */
const driftSampleTime = 250;

/** How many levels of Momentum the ship's helm holds. */
function getMomentum(ship: Ship): number {
    return ship.helmState.getEffects().find(effect => effect.type === 'momentum')?.level ?? 0;
}

/**
 * Spend up to the given levels of the ship's Momentum, drawing a card for the helm if any were spent (or one for each level spent, if it says so).
 * Every card that spends Momentum does so this way, so that a burst of maneuvers that built it up and then cashed it in leaves the helm with a card to carry on with.
 */
function spendMomentum(ship: Ship, levels: number, drawForEach = false) {
    const spent = Math.min(levels, getMomentum(ship));
    if (spent <= 0) {
        return;
    }

    ship.helmState.adjustEffectLevel('momentum', -spent);
    ship.helmState.drawFromTop(drawForEach ? spent : 1);
}

/**
 * Have the ship's own weapons be more accurate, by the given percentage points, until the maneuver now being flown ends, however it ends. Doing it again adds to what's there.
 * The ship counts as holding steady meanwhile, so weapons that need a steady aim have it (see `TacticalState`).
 */
/**
 * Which way Pirouette goes round the target, in the map's terms (1 for the way Math.atan2's angles increase): the way the ship is already moving round it,
 * or failing that, the way it's facing off the line to it, or failing that, 1.
 */
function getPirouetteDirection(ship: Ship, target: GameObject, time: number): number {
    const start = ship.getPosition(time);
    const soon = ship.getPosition(time + driftSampleTime);
    const targetStart = target.getPosition(time);
    const targetSoon = target.getPosition(time + driftSampleTime);
    const offset = { x: start.x - targetStart.x, y: start.y - targetStart.y };
    const range = Math.hypot(offset.x, offset.y);
    if (range < 1e-6) {
        return 1;
    }

    // How fast it's moving round the target, in units per second, and how far its facing points off the line to it.
    const relative = { x: (soon.x - start.x) - (targetSoon.x - targetStart.x), y: (soon.y - start.y) - (targetSoon.y - targetStart.y) };
    const roundSpeed = (offset.x * relative.y - offset.y * relative.x) / range / driftSampleTime * 1000;
    if (Math.abs(roundSpeed) > 0.2) {
        return Math.sign(roundSpeed);
    }

    const facingRound = (offset.x * -Math.sin(start.angle) - offset.y * Math.cos(start.angle)) / range;
    return Math.abs(facingRound) > 0.1 ? Math.sign(facingRound) : 1;
}

function steadyAim(ship: Ship, accuracy: number) {
    const helm = ship.helmState;
    const alreadySteady = helm.hasEffect('holdingSteady');
    helm.adjustEffectLevel('holdingSteady', accuracy);

    if (!alreadySteady) {
        helm.whenActiveManeuverEnds(() => helm.removeEffect('holdingSteady', 'expired'));
    }
}

/** A maneuver that also adds as many levels of Momentum as its `momentum` parameter says. */
const playMomentumBuilder: LocationTargetCardFunctionality['play'] = (world, ship, cardInstance, cardDefinition, location, parameters) => {
    if (!applyMotionCard(world, ship, cardInstance, cardDefinition, location, parameters)) {
        return false;
    }

    ship.helmState.adjustEffectLevel('momentum', parameters['momentum']);
    return true;
};

/** A Sweep finishes facing the closest hostile ship, as of when it sets off. */
const playSweep: LocationTargetCardFunctionality['play'] = (world, ship, cardInstance, cardDefinition, location, parameters) => {
    const time = world.currentTime;
    const hostile = findClosestHostile(world, ship, ship.getPosition(time), time);
    return applyMotionCard(world, ship, cardInstance, cardDefinition, location, parameters, { hostilePosition: hostile?.getPosition(time) });
};

/**
 * Have the ship fly a posture: a maneuver that lasts for the card's `duration` (in seconds) and ends where it began.
 * It stays put throughout, unless it's given offsets to pass through on the way: distances to the right of its heading (negative for left), evenly spaced in time.
 */
function startPosture(world: World, ship: Ship, card: CardState, parameters: CardParameters, sidewaysOffsets: number[] = []) {
    const startTime = world.currentTime;
    const endTime = startTime + (parameters['duration'] ?? 0) * 1000;
    const position = ship.getPosition(startTime);
    const stepDuration = (endTime - startTime) / (sidewaysOffsets.length + 1);

    // The unit vector pointing to the right of the ship's heading.
    const right = { x: -Math.sin(position.angle), y: Math.cos(position.angle) };

    ship.setMotion(
        new MotionKeyframe(startTime, position.x, position.y, position.angle),
        ...sidewaysOffsets.map((offset, index) => new MotionKeyframe(
            startTime + stepDuration * (index + 1),
            position.x + right.x * offset,
            position.y + right.y * offset,
            position.angle
        )),
        new MotionKeyframe(endTime, position.x, position.y, position.angle)
    );

    ship.helmState.setActiveManeuver(new CardCooldownState(card, startTime, endTime, parameters['cost']));
}

/**
 * What playing one of the evasive maneuver patterns does: the ship flies the pattern's path from where it is and which way it faces, so it's the same each time.
 * The evasion comes from the card being flown, and the ship's own weapons are less accurate until the pattern ends, even if that's early.
 */
function playEvasivePattern(pattern: EvasivePatternType): NoTargetCardFunctionality['play'] {
    return (world, ship, parameters, card) => {
        const startTime = world.currentTime;
        const keyframes = calculatePatternPath(pattern, ship.getPosition(startTime));

        ship.setMotion(...keyframes.map(({ time, x, y, angle }) => new MotionKeyframe(startTime + time, x, y, angle)));
        ship.helmState.setActiveManeuver(new CardCooldownState(card, startTime, startTime + evasivePatternDuration, parameters['cost']));

        const helm = ship.helmState;
        helm.removeEffect('jinking', 'expired');
        helm.adjustEffectLevel('jinking', parameters['accuracyLoss']);
        helm.whenActiveManeuverEnds(() => helm.removeEffect('jinking', 'expired'));
        return true;
    };
}

/** The ship hostile to the given one that is closest to where it is, at the given time, if there are any. A sensor ghost counts as one: it looks like a ship to those it's hostile to. */
function findClosestHostile(world: World, ship: Ship, position: Vector2D, time: number): GameObject | undefined {
    const registry = world.factionRegistry;
    let closest: GameObject | undefined;
    let closestDistanceSq = Infinity;

    for (const other of world.objects.values()) {
        if (other === ship || !(other instanceof Ship || other instanceof SensorGhost) || !registry.areHostile(ship, other)) {
            continue;
        }

        const otherDistanceSq = distanceSq(position, other.getPosition(time));
        if (otherDistanceSq < closestDistanceSq) {
            closest = other;
            closestDistanceSq = otherDistanceSq;
        }
    }

    return closest;
}

/** Where a ship flying relative to another ship wants to be at some time, and which way it wants to face there. Either is left out to keep to where, or the way, it is now. */
type Station = { position?: Vector2D; facing?: number };

/** Works out the station for the given time, for a ship that is at the given place at that point in its planned move. */
type StationPlan = (time: number, from: Vector2D) => Station;

/** How fast a ship keeping station can move, in units per second (before its maneuver speed is applied), and turn, in radians per millisecond. */
type StationLimits = { speed: number; turnRate: number };

const defaultStationLimits: StationLimits = { speed: stationMaxSpeed, turnRate: lockOnTurnRate };

/**
 * Have the ship head for its station for the next few steps, no further than the given end time, moving no faster than the limits allow (the station speed,
 * unless a card says otherwise), while turning to face the way the station says, no faster than they allow either (the locked-on turn rate, unless a card says otherwise).
 * The limits are scaled by how fast the helm flies a maneuver of the given cost, as it is at each step, so helm power added or taken away part way through counts.
 * Planning uses the same short keyframes as Lock On, and each step heads for where the station will be at that step's time.
 */
function steerToStation(world: World, ship: Ship, endTime: number, plan: StationPlan, cost: number, limits: StationLimits = defaultStationLimits) {
    const startTime = world.currentTime;
    const position = ship.getPosition(startTime);
    const maxSpeed = limits.speed * ship.helmState.getManeuverSpeedMultiplier(cost) / 1000;
    const turnMultiplier = ship.helmState.getManeuverTurnMultiplier(cost);

    // Start from a "now" keyframe, so the move carries on from wherever the ship currently is.
    const keyframes = [new MotionKeyframe(startTime, position.x, position.y, position.angle)];
    let { x, y, angle } = position;
    let time = startTime;

    for (let step = 1; step <= lockOnStepsAhead && time < endTime; step++) {
        const stepTime = Math.min(startTime + step * lockOnStepDuration, endTime);
        const stepDuration = stepTime - time;
        const station = plan(stepTime, { x, y });

        if (station.position) {
            const toStation = { x: station.position.x - x, y: station.position.y - y };
            const stationDistance = Math.hypot(toStation.x, toStation.y);
            const moveDistance = Math.min(stationDistance, maxSpeed * stepDuration);
            if (stationDistance > 0) {
                x += toStation.x / stationDistance * moveDistance;
                y += toStation.y / stationDistance * moveDistance;
            }
        }

        if (station.facing !== undefined) {
            const maxTurn = limits.turnRate * turnMultiplier * stepDuration;
            angle += Math.max(-maxTurn, Math.min(maxTurn, clampAngle(station.facing - angle)));
        }

        time = stepTime;
        keyframes.push(new MotionKeyframe(time, x, y, angle));
    }

    ship.setMotion(...keyframes);
}

/**
 * Have the ship fly a maneuver relative to the target ship, for the card's `duration` (in seconds), re-planning its motion every step until it ends.
 * The plan is made once, as the maneuver starts: it can refuse (by returning null), which stops the card being played. Losing sight of the target calls the maneuver off.
 */
function startRelativeManeuver(
    world: World,
    ship: Ship,
    target: GameObject,
    parameters: CardParameters,
    card: CardState,
    makePlan: (startTime: number) => StationPlan | null,
    /** Called on every update while the maneuver carries on, for cards that do something else as it goes. */
    onStep?: (currentTime: number) => void,
    /** How fast the ship can move and turn, if not as any ship keeping station does. */
    limits: StationLimits = defaultStationLimits
): boolean {
    const startTime = world.currentTime;
    const endTime = startTime + (parameters['duration'] ?? 0) * 1000;

    const plan = makePlan(startTime);
    if (!plan) {
        return false;
    }

    // The maneuver's end can be put back while it's flown (see `HelmState.extendActiveManeuver`), so it's always read from there.
    const maneuver = new CardCooldownState(card, startTime, endTime, parameters['cost']);
    steerToStation(world, ship, maneuver.endTime, plan, parameters['cost'] ?? 0, limits);
    ship.helmState.setActiveManeuver(maneuver);

    // Keep planning the move a short way ahead until the maneuver ends.
    let lastSteerTime = startTime;
    ship.helmState.whileActiveManeuverFlies((currentTime) => {
        if (ship.helmState.resolveShipTarget(target.id) !== target) {
            ship.helmState.cancelActiveManeuver();
        } else {
            if (currentTime - lastSteerTime >= lockOnStepDuration) {
                lastSteerTime = currentTime;
                steerToStation(world, ship, maneuver.endTime, plan, parameters['cost'] ?? 0, limits);
            }
            onStep?.(currentTime);
        }
    });
    return true;
}

/**
 * The plan for circling the target ship at its `radius`, at the steady `speed` the card gives (in units per second): the ship spirals in (or out) to that range
 * over the first part of it, at that speed, then keeps going round at that range. The circle is centred on where the target is, as it moves.
 * The ship's heading is along the circle, keeping the target square to one side, unless it's to face the target all the way round.
 */
function planCircle(ship: Ship, target: GameObject, startTime: number, parameters: CardParameters, faceTarget: boolean): StationPlan {
    const position = ship.getPosition(startTime);
    const targetPosition = target.getPosition(startTime);
    const radius = parameters['radius'] ?? 0;

    // The speed round the circle, and also how fast the ship closes in (or backs off) to it, in units per millisecond.
    const speed = (parameters['speed'] ?? 0) / 1000;
    const startRange = Math.hypot(position.x - targetPosition.x, position.y - targetPosition.y);
    // The range eases in and out, so on average it closes at two thirds of the speed round, so as not to go much faster than that while doing both.
    const rampTime = Math.max(500, Math.abs(startRange - radius) / speed * 1.5);
    const rangeAt = (elapsed: number) => radius + (startRange - radius) * (1 - Math.min(1, elapsed / rampTime) ** 2 * (3 - 2 * Math.min(1, elapsed / rampTime)));

    // Go whichever way round needs the smaller turn from the ship's heading to start with.
    // The bearing is measured as Math.atan2 does, the opposite way round to a ship's angle, so headings along the circle are negated to compare them with one.
    const startBearing = startRange > 1e-6 ? Math.atan2(position.y - targetPosition.y, position.x - targetPosition.x) : -position.angle + Math.PI / 2;
    const turnOneWay = Math.abs(clampAngle(-(startBearing + Math.PI / 2) - position.angle));
    const turnTheOther = Math.abs(clampAngle(-(startBearing - Math.PI / 2) - position.angle));
    const direction = turnOneWay <= turnTheOther ? 1 : -1;

    // How far round it has gone after a while: at the same speed throughout, whatever the range, so further round for each unit of the way the closer it is.
    const bearingStep = 50;
    const bearingAt = (elapsed: number) => {
        let bearing = startBearing;
        for (let at = 0; at < elapsed; at += bearingStep) {
            const step = Math.min(bearingStep, elapsed - at);
            bearing += direction * speed * step / Math.max(rangeAt(at + step / 2), 0.5);
        }
        return bearing;
    };

    return (time) => {
        const targetAt = target.getPosition(time);
        const elapsed = Math.max(0, time - startTime);
        const bearing = bearingAt(elapsed);
        const range = rangeAt(elapsed);
        const stationPosition = { x: targetAt.x + Math.cos(bearing) * range, y: targetAt.y + Math.sin(bearing) * range };

        return {
            position: stationPosition,
            facing: faceTarget ? determineAngle(stationPosition, targetAt) : -(bearing + direction * Math.PI / 2),
        };
    };
}

/**
 * What playing one of the Work the Angle options does: keep off the given side of the target ship, at the card's range, facing it, whichever way it turns.
 * While the ship is within the card's arc of straight out from that side, its weapons are more accurate against the systems on that side, until the maneuver ends however it ends.
 */
function playWorkTheAngle(side: SystemSide): ShipTargetCardFunctionality['play'] {
    return (world, ship, target, parameters, card) => {
        const range = parameters['range'] ?? 0;
        if (!startRelativeManeuver(world, ship, target, parameters, card, () => (time, from) => {
            // A ship's angle goes the opposite way round to Math.atan2's, so a direction points along (cos, -sin).
            const targetAt = target.getPosition(time);
            const outward = getSideDirection(targetAt.angle, side);
            return {
                position: { x: targetAt.x + Math.cos(outward) * range, y: targetAt.y - Math.sin(outward) * range },
                facing: determineAngle(from, targetAt),
            };
        })) {
            return false;
        }

        // Starting this maneuver has already ended any earlier one, and the effect with it.
        const helm = ship.helmState;
        helm.angleTargetId = target.id;
        helm.angleSide = side;
        helm.angleArc = (parameters['arc'] ?? 0) * Math.PI / 180;
        helm.angleAccuracy = parameters['accuracy'] ?? 0;
        helm.addEffect('workingTheAngle');
        helm.whenActiveManeuverEnds(() => helm.removeEffect('workingTheAngle', 'expired'));
        return true;
    };
}

/** How fast a circling ship can move and turn, which has to be fast enough to keep up with the circle round a moving target, and face the way it says. */
const circleLimits: StationLimits = { speed: 5, turnRate: Math.PI / 1000 };

export const cards = defineEngineCards(sharedCards, {
    warpAway: {
        play: (world, ship) => {
            return world.departures?.warpAway(ship) === true;
        },
    },
    slowAndSteady: {
        aiEvaluator: locationCardEvaluator('slowAndSteady'),
        play: applyMotionCard,
    },
    backAway: {
        aiEvaluator: locationCardEvaluator('backAway'),
        play: applyMotionCard,
    },
    zigZag: {
        synergy: { provides: ['momentum'] },
        aiEvaluator: locationCardEvaluator('zigZag'),
        play: applyMotionCard,
    },
    sharpTurn: {
        synergy: { provides: ['momentum'] },
        aiEvaluator: locationCardEvaluator('sharpTurn'),
        play: applyMotionCard,
    },
    strafe: {
        synergy: { provides: ['steadyPlatform'] },
        aiEvaluator: locationCardEvaluator('strafe'),
        play: applyMotionCard,
    },
    sweepLeft: {
        aiEvaluator: locationCardEvaluator('sweepLeft'),
        play: playSweep,
    },
    sweepRight: {
        aiEvaluator: locationCardEvaluator('sweepRight'),
        play: playSweep,
    },
    pivot: {
        synergy: { provides: ['steadyPlatform'] },
        aiEvaluator: locationCardEvaluator('pivot'),
        play: applyMotionCard,
    },
    sweep: {
        synergy: { provides: ['momentum'] },
        aiEvaluator: choiceEvaluator(['sweepLeft', 'sweepRight']),
    },
    burn: {
        synergy: { provides: ['momentum'] },
        aiEvaluator: locationCardEvaluator('burn'),
        play: playMomentumBuilder,
    },
    thrusterKick: {
        synergy: { provides: ['momentum'] },
        aiEvaluator: locationCardEvaluator('thrusterKick'),
        play: playMomentumBuilder,
    },
    punchIt: {
        synergy: { wants: ['momentum'] },
        aiEvaluator: locationCardEvaluator('punchIt'),
        play: (world, ship, cardInstance, cardDefinition, location, parameters) => {
            // The Momentum held before this maneuver starts is what speeds it up: starting it can add a level, which only counts towards later ones.
            const momentum = getMomentum(ship);
            const speedMultiplier = 1 + momentum * (parameters['speedPerMomentum'] ?? 0) / 100;

            if (!applyMotionCard(world, ship, cardInstance, { ...cardDefinition, baseSpeed: cardDefinition.baseSpeed * speedMultiplier }, location, parameters)) {
                return false;
            }

            // The card itself is harder to hit with for as long as it's being flown, as that's where a maneuver's evasion is read from.
            const extraEvasion = momentum * (parameters['evasionPerMomentum'] ?? 0);
            if (extraEvasion !== 0) {
                cardInstance.modifyParameter('evasion', extraEvasion);
                ship.helmState.whenActiveManeuverEnds(() => cardInstance.modifyParameter('evasion', -extraEvasion));
            }

            // Spend all of it, including any level that starting this maneuver just added, drawing a card for each level.
            spendMomentum(ship, getMomentum(ship), true);
            return true;
        },
    },
    drift: {
        synergy: { wants: ['momentum'] },
        play: (world, ship, cardInstance, _cardDefinition, location, parameters) => {
            const momentum = getMomentum(ship);
            if (momentum <= 0) {
                return false;
            }

            // Which way the ship is going, and how fast, from where its motion has it a moment from now.
            const now = world.currentTime;
            const start = ship.getPosition(now);
            const soon = ship.getPosition(now + driftSampleTime);
            const velocity = { x: (soon.x - start.x) / driftSampleTime * 1000, y: (soon.y - start.y) / driftSampleTime * 1000 };

            const path = calculateDriftPath(start, velocity, momentum * (parameters['distancePerMomentum'] ?? 0), location);
            if (!path) {
                return false;
            }

            ship.setMotion(...path.map(keyframe => new MotionKeyframe(now + keyframe.time, keyframe.x, keyframe.y, keyframe.angle)));
            ship.helmState.setActiveManeuver(new CardCooldownState(cardInstance, now, now + path[path.length - 1].time, parameters['cost']));

            // The card itself is harder to hit with for as long as it's being flown, as that's where a maneuver's evasion is read from.
            const extraEvasion = momentum * (parameters['evasionPerMomentum'] ?? 0);
            if (extraEvasion !== 0) {
                cardInstance.modifyParameter('evasion', extraEvasion);
                ship.helmState.whenActiveManeuverEnds(() => cardInstance.modifyParameter('evasion', -extraEvasion));
            }

            // All the Momentum is spent, including any level that starting this maneuver just added.
            spendMomentum(ship, getMomentum(ship));
            return true;
        },
    },
    // The cards below that take no target have no AI evaluator, so the AI never plays them.
    overdrive: {
        synergy: { provides: ['momentum', 'flux'] },
        play: (_world, ship) => {
            // Playing it again while it lasts starts its time over.
            ship.helmState.addEffect('overdrive');
            return true;
        },
    },
    juke: {
        synergy: { wants: ['momentum'] },
        play: (world, ship, parameters, card) => {
            const momentumCost = parameters['momentumCost'] ?? 0;
            if (getMomentum(ship) < momentumCost) {
                return false;
            }

            // Step away from the nearest hostile ship.
            const now = world.currentTime;
            const start = ship.getPosition(now);
            const side = getSideAwayFrom(start, findClosestHostile(world, ship, start, now)?.getPosition(now));
            const path = calculateJukePath(start, side, parameters['distance'] ?? 0);

            ship.setMotion(...path.map(keyframe => new MotionKeyframe(now + keyframe.time, keyframe.x, keyframe.y, keyframe.angle)));
            ship.helmState.setActiveManeuver(new CardCooldownState(card, now, now + jukeDuration, parameters['cost']));
            spendMomentum(ship, momentumCost);

            // Every ship aiming at this one loses its aim on it. (A sensor ghost has no weapons.)
            for (const other of world.objects.values()) {
                if (other !== ship && other instanceof Ship) {
                    other.tacticalState.loseAimOn(ship.id);
                }
            }
            return true;
        },
    },
    snapRoll: {
        synergy: { provides: ['momentum'] },
        play: (world, ship, parameters, card) => {
            // It cuts another maneuver short, so can't be played without one.
            if (!ship.helmState.activeManeuver) {
                return false;
            }

            // Flip round to face back the way the ship is going, sliding on, turning through the side the nearest hostile ship is on. Where it's going is read from where its motion has it a moment from now.
            const now = world.currentTime;
            const start = ship.getPosition(now);
            const soon = ship.getPosition(now + driftSampleTime);
            const velocity = { x: (soon.x - start.x) / driftSampleTime * 1000, y: (soon.y - start.y) / driftSampleTime * 1000 };
            const path = calculateSnapRollPath(start, velocity, findClosestHostile(world, ship, start, now)?.getPosition(now), parameters['distance'] ?? 0);

            ship.setMotion(...path.map(keyframe => new MotionKeyframe(now + keyframe.time, keyframe.x, keyframe.y, keyframe.angle)));

            // It counts as the maneuver it interrupts ending, so gains a level of Momentum as following on from it would.
            ship.helmState.setActiveManeuver(new CardCooldownState(card, now, now + snapRollDuration, parameters['cost']), { cutsShort: true });

            return true;
        },
    },
    evasiveManeuvers: {},
    patternAlpha: { play: playEvasivePattern('patternAlpha') },
    patternBeta: { play: playEvasivePattern('patternBeta') },
    patternGamma: { play: playEvasivePattern('patternGamma') },
    broadside: {
        synergy: { provides: ['steadyPlatform'] },
        aiEvaluator: locationCardEvaluator('broadside'),
        play: (world, ship, cardInstance, cardDefinition, location, parameters) => {
            // It turns towards the closest hostile ship, as of when it sets off.
            const time = world.currentTime;
            const hostile = findClosestHostile(world, ship, ship.getPosition(time), time);
            return applyMotionCard(world, ship, cardInstance, cardDefinition, location, parameters, { hostilePosition: hostile?.getPosition(time) });
        },
    },
    // The AI never plays this, as it has no evaluator.
    slingshot: {
        synergy: { provides: ['momentum'] },
        play: (world, ship, cardInstance, cardDefinition, location, parameters) => {
            // It swings round the closest hostile ship, as of when it sets off, so it can't be played with none.
            const time = world.currentTime;
            const hostile = findClosestHostile(world, ship, ship.getPosition(time), time);
            if (!hostile || !applyMotionCard(world, ship, cardInstance, cardDefinition, location, parameters, { hostilePosition: hostile.getPosition(time) })) {
                return false;
            }

            ship.helmState.adjustEffectLevel('momentum', parameters['momentum']);
            return true;
        },
    },
    lockOn: {
        synergy: { provides: ['steadyPlatform'] },
        play: (world, ship, target, parameters, card) => {
            // Stop, then keep turning to face the target, wherever it goes. The ship stays where it stopped, as no station position is given.
            const played = startRelativeManeuver(world, ship, target, parameters, card, () => (time, from) => ({
                facing: determineAngle(from, target.getPosition(time)),
            }));
            if (!played) {
                return false;
            }

            // The ship's own weapons are more accurate until the lock ends, even if that's early.
            const helm = ship.helmState;
            helm.removeEffect('holdingSteady', 'expired');
            helm.adjustEffectLevel('holdingSteady', parameters['accuracy']);
            helm.whenActiveManeuverEnds(() => helm.removeEffect('holdingSteady', 'expired'));
            return true;
        },
    },
    standOff: {
        synergy: { provides: ['steadyPlatform'] },
        play: (world, ship, target, parameters, card) => {
            // Keep the range the ship starts at, or the card's range if that's further, by backing straight away from the target when it comes closer. It never closes in.
            const startTime = world.currentTime;
            const range = Math.max(parameters['range'] ?? 0, Math.sqrt(distanceSq(ship.getPosition(startTime), target.getPosition(startTime))));

            return startRelativeManeuver(world, ship, target, parameters, card, () => (time, from) => {
                const targetAt = target.getPosition(time);
                const facing = determineAngle(from, targetAt);
                const gap = Math.hypot(from.x - targetAt.x, from.y - targetAt.y);
                if (gap >= range || gap < 1e-6) {
                    return { facing };
                }

                const scale = range / gap;
                return { position: { x: targetAt.x + (from.x - targetAt.x) * scale, y: targetAt.y + (from.y - targetAt.y) * scale }, facing };
            });
        },
    },
    holdFast: {
        synergy: { wants: ['steadyPlatform'] },
        play: (_world, ship, parameters) => {
            // Not a maneuver, so the one being flown carries on: it just lasts longer. One that was flying to a point ends with the ship holding still there.
            const helm = ship.helmState;
            if (!helm.flyingSteadyPlatform || !helm.extendActiveManeuver((parameters['duration'] ?? 0) * 1000)) {
                return false;
            }

            steadyAim(ship, parameters['accuracy'] ?? 0);
            return true;
        },
    },
    whipRound: {
        synergy: { provides: ['steadyPlatform'], wants: ['momentum'] },
        play: (world, ship, target, parameters, card) => {
            const momentum = getMomentum(ship);
            if (momentum <= 0 || momentum < (parameters['minMomentum'] ?? 0)) {
                return false;
            }

            // Snap round onto the target, then keep it in the nose, wherever it goes, with the ship staying where it is. The hold lasts longer for each level of Momentum.
            const startTime = world.currentTime;
            const position = ship.getPosition(startTime);
            const turnTime = Math.abs(clampAngle(determineAngle(position, target.getPosition(startTime)) - position.angle)) / whipRoundTurnRate;
            const holdTime = ((parameters['baseDuration'] ?? 0) + momentum * (parameters['durationPerMomentum'] ?? 0)) * 1000;
            const limits = { speed: stationMaxSpeed, turnRate: whipRoundTurnRate };

            const played = startRelativeManeuver(world, ship, target, { ...parameters, duration: (turnTime + holdTime) / 1000 }, card, () => (time, from) => ({
                facing: determineAngle(from, target.getPosition(time)),
            }), undefined, limits);
            if (!played) {
                return false;
            }

            // The ship's own weapons are more accurate for each level spent, until the maneuver ends. All the Momentum is spent, including any level that starting it just added.
            steadyAim(ship, momentum * (parameters['accuracyPerMomentum'] ?? 0));
            spendMomentum(ship, getMomentum(ship));
            return true;
        },
    },
    orbit: {
        synergy: { provides: ['momentum'] },
        play: (world, ship, target, parameters, card) => {
            // Circling builds Momentum: a level for every interval spent at it.
            const interval = (parameters['momentumInterval'] ?? 0) * 1000;
            let lastMomentumTime = world.currentTime;

            return startRelativeManeuver(world, ship, target, parameters, card, startTime => planCircle(ship, target, startTime, parameters, false), (currentTime) => {
                while (interval > 0 && currentTime - lastMomentumTime >= interval) {
                    lastMomentumTime += interval;
                    ship.helmState.adjustEffectLevel('momentum', parameters['momentum']);
                }
            }, circleLimits);
        },
    },
    circleStrafe: {
        play: (world, ship, target, parameters, card) => startRelativeManeuver(world, ship, target, parameters, card, startTime => planCircle(ship, target, startTime, parameters, true), undefined, circleLimits),
    },
    interpose: {
        play: (world, ship, target, parameters, card) => {
            const played = startRelativeManeuver(world, ship, target, parameters, card, () => (time, from) => {
                // Whichever hostile ship is closest to the target at the time is the one to get in front of. With none about, the ship stays where it is.
                const targetAt = target.getPosition(time);
                const hostile = findClosestHostile(world, ship, targetAt, time);
                if (!hostile) {
                    return {};
                }

                const hostileAt = hostile.getPosition(time);
                const gap = Math.hypot(hostileAt.x - targetAt.x, hostileAt.y - targetAt.y);
                if (gap === 0) {
                    return {};
                }

                // Half way between them, or no further from the target than the interpose distance when they're far apart.
                const along = Math.min(gap / 2, interposeDistance) / gap;
                return {
                    position: { x: targetAt.x + (hostileAt.x - targetAt.x) * along, y: targetAt.y + (hostileAt.y - targetAt.y) * along },
                    facing: determineAngle(from, hostileAt),
                };
            });

            // While it holds its place, shots at the target ship that pass through it are taken by it (see `getInterceptingShip`). That ends with the maneuver, however it ends.
            if (played && target instanceof Ship && screenShip(ship, target)) {
                ship.helmState.whenActiveManeuverEnds(() => unscreenShip(ship, target));
            }
            return played;
        },
    },
    shadow: {
        play: (world, ship, target, parameters, card) => {
            if (!startRelativeManeuver(world, ship, target, parameters, card, () => (time, from) => {
                // The station is directly behind the target, whichever way it's heading, and the ship faces the target from there.
                // A ship's angle goes the opposite way round to Math.atan2's, so it points along (cos, -sin).
                const targetAt = target.getPosition(time);
                return {
                    position: { x: targetAt.x - Math.cos(targetAt.angle) * shadowDistance, y: targetAt.y + Math.sin(targetAt.angle) * shadowDistance },
                    facing: determineAngle(from, targetAt),
                };
            })) {
                return false;
            }

            // The ship's weapons ignore the target's evasion for as long as it's within the rear arc, until the maneuver ends however it ends (see `TacticalState.determineAccuracy`).
            // Starting this maneuver has already ended any earlier shadow, and the effect with it.
            const helm = ship.helmState;
            helm.shadowTargetId = target.id;
            helm.shadowRearArc = (parameters['rearArc'] ?? 0) * Math.PI / 180;
            helm.addEffect('shadowing');
            helm.whenActiveManeuverEnds(() => helm.removeEffect('shadowing', 'expired'));
            return true;
        },
    },
    workTheAngle: {},
    workTheAngleBow: { play: playWorkTheAngle('bow') },
    workTheAnglePort: { play: playWorkTheAngle('port') },
    workTheAngleStarboard: { play: playWorkTheAngle('starboard') },
    pirouette: {
        synergy: { wants: ['momentum'] },
        play: (world, ship, target, parameters, card) => {
            const momentumCost = parameters['momentumCost'] ?? 0;
            if (getMomentum(ship) < momentumCost) {
                return false;
            }

            // Straight in to the circle round the target, then half way round it, facing it all the way, then still on the side of it opposite where it came in until the maneuver ends.
            // Which way round has nothing to do with which way the target faces: it's whichever way the ship is already going round it, so as not to throw it back the other way.
            // The circle is worked out from where the target is as it moves.
            const radius = parameters['radius'] ?? 0;
            const startTime = world.currentTime;
            const start = ship.getPosition(startTime);
            const targetStart = target.getPosition(startTime);
            const speed = pirouetteSpeed * ship.helmState.getManeuverSpeedMultiplier(parameters['cost'] ?? 0);
            const gap = Math.hypot(start.x - targetStart.x, start.y - targetStart.y);
            const duration = (Math.abs(gap - radius) + Math.PI * radius) / speed + pirouetteHoldTime / 1000;
            const direction = getPirouetteDirection(ship, target, startTime);

            // Angles round the target here are in the map's terms (as Math.atan2 gives them), not ships' angles.
            let circle: { startTime: number; startAngle: number } | null = null;
            const onCircle = (targetAt: Vector2D, angle: number) => ({ x: targetAt.x + Math.cos(angle) * radius, y: targetAt.y + Math.sin(angle) * radius });

            // It faces the target from where it's heading for at each step, rather than from where it starts that step, or going round it'd always be a step behind.
            const station = (targetAt: Vector2D, position: Vector2D) => ({ position, facing: determineAngle(position, targetAt) });

            const played = startRelativeManeuver(world, ship, target, { ...parameters, duration }, card, () => (time, from) => {
                const targetAt = target.getPosition(time);

                if (!circle) {
                    const offset = { x: from.x - targetAt.x, y: from.y - targetAt.y };
                    const range = Math.hypot(offset.x, offset.y);
                    const angle = range > 1e-6 ? Math.atan2(offset.y, offset.x) : 0;
                    if (Math.abs(range - radius) > pirouetteTolerance) {
                        return { position: onCircle(targetAt, angle), facing: determineAngle(from, targetAt) };
                    }

                    circle = { startTime: time, startAngle: angle };
                }

                const swept = Math.max(0, Math.min(Math.PI, (time - circle.startTime) / 1000 * speed / radius));
                return station(targetAt, onCircle(targetAt, circle.startAngle + direction * swept));
            }, undefined, { speed: pirouetteSpeed * 1.2, turnRate: pirouetteTurnRate });
            if (!played) {
                return false;
            }

            spendMomentum(ship, momentumCost);
            return true;
        },
    },
    attackRun: {
        play: (world, ship, target, parameters, card) => {
            // A pass at the target, facing it all the way: in alongside it, on whichever side of it the ship is on, then round behind it, where it stays.
            // A ship that starts behind the target goes straight there. The stations are worked out from where the target is, and faces, as it moves.
            const passDistance = parameters['passDistance'] ?? 0;
            const startTime = world.currentTime;
            const start = ship.getPosition(startTime);
            const targetStart = target.getPosition(startTime);

            // The target faces along (cos, -sin) of its angle, so its left is along (-sin, -cos).
            const offset = { x: start.x - targetStart.x, y: start.y - targetStart.y };
            const ahead = offset.x * Math.cos(targetStart.angle) - offset.y * Math.sin(targetStart.angle);
            const leftness = -offset.x * Math.sin(targetStart.angle) - offset.y * Math.cos(targetStart.angle);
            const side = leftness >= 0 ? 1 : -1;
            let passed = ahead < 0;

            const played = startRelativeManeuver(world, ship, target, parameters, card, () => (time, from) => {
                const targetAt = target.getPosition(time);
                const facing = determineAngle(from, targetAt);
                const alongside = {
                    x: targetAt.x + side * passDistance * -Math.sin(targetAt.angle),
                    y: targetAt.y + side * passDistance * -Math.cos(targetAt.angle),
                };

                if (!passed && Math.hypot(alongside.x - from.x, alongside.y - from.y) > attackRunPassTolerance) {
                    return { position: alongside, facing };
                }
                passed = true;

                const behind = { x: targetAt.x - passDistance * Math.cos(targetAt.angle), y: targetAt.y + passDistance * Math.sin(targetAt.angle) };
                return { position: behind, facing };
            });
            if (!played) {
                return false;
            }

            // Tactical has more power for as long as this maneuver is flown, even if it's called off early.
            // Starting this maneuver has already ended any earlier attack run, and the power with it.
            const tactical = ship.tacticalState;
            tactical.adjustEffectLevel('attackRun', parameters['power']);
            ship.helmState.whenActiveManeuverEnds(() => tactical.removeEffect('attackRun', 'expired'));
            return true;
        },
    },
});
