import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { isLeveledSystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { particleEffects } from 'content/systems/science/effects/scienceEffects.shared';
import { scanEvaluator } from 'engine/ai/evaluators/science';
import { applyMotionCard } from 'engine/cards/applyMotionCard';
import { defineEngineCards } from 'engine/content/EngineContent';
import { SensorGhost } from 'engine/state/SensorGhost';
import { cards as sharedCards } from './scienceCards.shared';
import type { Ship } from 'engine/state/Ship';
import type { SystemEffect } from 'engine/state/systems/engineer/SystemEffect';
import type { SystemState } from 'engine/state/systems/SystemState';

/** How far either side of the ship's course Ghost Fleet's ghosts fly off, in radians. */
const ghostFleetTurn = Math.PI / 3;
/** How fast they go at the least, in units a second, so that they part even if the ship is still. */
const ghostFleetMinSpeed = 2;

export const cards = defineEngineCards(sharedCards, {
    passiveScan: {
        aiEvaluator: scanEvaluator,
    },
    antiprotonScan: {
        synergy: { provides: ['particles'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, _ship, target, targetSystem, parameters) => {
            target.getSystem(targetSystem).adjustEffectLevel('antiprotonResidue', parameters.effectLevel);
            return true;
        },
    },
    tetryonScan: {
        synergy: { provides: ['particles'] },
        aiEvaluator: scanEvaluator,
        // What it does to the shields shows on the hull, and the rest on the scanned system, so that an engineer can see, and purge, each where it does its harm.
        scan: (_world, _ship, target, targetSystem, parameters) => {
            target.hullState.scrambleShields(parameters.scrambleCards);
            target.getSystem(targetSystem).adjustEffectLevel('tetryonSaturation', parameters.accuracyIncrease);
            return true;
        },
    },
    chronitonScan: {
        synergy: { provides: ['particles'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, _ship, target, targetSystem) => {
            target.getSystem(targetSystem).addEffect('chronitonSaturation');
            return true;
        },
    },
    polaronScan: {
        synergy: { provides: ['particles'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, _ship, target, targetSystem, parameters) => {
            target.getSystem(targetSystem).adjustEffectLevel('polaronBombardment', parameters.effectLevel);
            return true;
        },
    },
    invertedPulseScan: {
        aiEvaluator: scanEvaluator,
        scan: (_world, ship) => {
            ship.scienceState.drawFromTop(2);
            return true;
        },
    },
    coherentBeamScan: {
        synergy: { provides: ['insight'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, ship, target, targetSystem) => {
            // Find a vulnerability straight away, rather than only when the system is scanned again.
            return ship.scienceState.findVulnerability(target, targetSystem);
        },
    },
    phasedBurstScan: {
        aiEvaluator: scanEvaluator,
        scan: (_world, ship) => {
            ship.scienceState.reduceCostOfNextCard();
            return true;
        },
    },
    phasedPolaronScan: {
        aiEvaluator: scanEvaluator,
        scan: (_world, ship) => {
            ship.scienceState.addEffect('polaronAccumulation');
            return true;
        },
    },
    coherentTetryonScan: {
        synergy: { provides: ['particles'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, _ship, target, targetSystem, parameters) => {
            target.getSystem(targetSystem).adjustEffectLevel('tetryonSaturation', parameters.accuracyIncrease);
            return true;
        },
    },
    coherentChronitonScan: {
        aiEvaluator: scanEvaluator,
        scan: (_world, ship, _target, _targetSystem, _parameters, { foundVulnerability }) => {
            // Only with a vulnerability to find, as a copy of this would otherwise fill the hand with more copies, without end.
            if (!foundVulnerability) {
                return false;
            }

            const sourceCard = ship.scienceState.getLastDrawnCard();
            if (sourceCard) {
                while (ship.scienceState.hand.length < ship.scienceState.maxHandSize) {
                    const expendableCopy = sourceCard.createExpendableCopy(ship.getCardId());
                    ship.scienceState.addCardToHand(expendableCopy);
                }
            }
            return true;
        },
    },
    invertedAntiprotonScan: {
        synergy: { provides: ['particles'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, _ship, target, targetSystem, parameters) => {
            for (const system of shipSystems) {
                if (system !== targetSystem) {
                    target.getSystem(system).adjustEffectLevel('antiprotonResidue', parameters.effectLevel);
                }
            }
            return true;
        },
    },
    invertedChronitonScan: {
        aiEvaluator: scanEvaluator,
        scan: (_world, ship, _target, _targetSystem, _parameters, { foundVulnerability }) => {
            // Only with a vulnerability to find, as two of these could otherwise keep drawing each other, without end.
            if (!foundVulnerability) {
                return false;
            }

            ship.scienceState.drawFromBottom(ship.scienceState.maxHandSize);
            return true;
        },
    },
    deepScan: {
        synergy: { provides: ['insight'], wants: ['particles'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, ship, target, targetSystem) => {
            const harmfulEffects = target.countNegativeEffects(targetSystem);
            ship.scienceState.gainInsight(harmfulEffects);
            return harmfulEffects > 0;
        },
    },
    phasedChronitonScan: {
        synergy: { provides: ['particles'], wants: ['particles'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, _ship, target, targetSystem) => {
            // Scanning the system again before it echoes starts its time over, as adding an effect that's already there does.
            target.getSystem(targetSystem).addEffect('chronitonEcho');
            return true;
        },
    },
    crossReference: {
        synergy: { provides: ['insight'] },
        aiEvaluator: scanEvaluator,
        scan: (_world, ship, _target, _targetSystem, parameters, { wasIdentified }) => {
            if (!wasIdentified) {
                return false;
            }

            ship.scienceState.gainInsight(parameters.extraInsight);
            return true;
        },
    },
    activePing: {
        synergy: { wants: ['ghost'] },
        scan: (world, ship, target, _targetSystem, parameters) => {
            ship.scienceState.identifyAllSystems(target);

            // Loud: every hostile ship within range, whether or not it could sense this one before, knows where it is for a while. If it has any ghosts, they seem to be what's pinging.
            const ghosts = [...world.objects.values()].filter(object => object instanceof SensorGhost && object.ownerId === ship.id);
            if (ghosts.length === 0) {
                ship.scienceState.endJam();
            }

            const loud = ghosts.length > 0 ? ghosts : [ship];
            for (const other of ship.shipsWithin(parameters.range)) {
                if (world.factionRegistry.areHostile(ship, other)) {
                    loud.forEach(({ id }) => other.revealObject(id, parameters.duration * 1000));
                }
            }
            return true;
        },
    },
    passiveListen: {
        synergy: { wants: ['ghost'] },
        aiEvaluator: scanEvaluator,
        // Quiet: a ship that's hidden stays so for longer.
        scan: (_world, ship, _target, _targetSystem, parameters) => ship.scienceState.extendJam(parameters.jamExtension * 1000),
    },
    jam: {
        synergy: { provides: ['ghost'] },
        play: (_world, ship) => {
            ship.scienceState.jam();
            return true;
        },
    },
    sensorGhost: {
        synergy: { provides: ['ghost'] },
        play: (world, ship, parameters) => {
            // The ghost is left where the ship is, and flies on the way the ship is going now, which the ship is free to change.
            world.add(new SensorGhost(world, ship, parameters.duration * 1000));
            return true;
        },
    },
    ghostFleet: {
        synergy: { provides: ['ghost'] },
        play: (world, ship, parameters) => {
            for (const turn of [-ghostFleetTurn, ghostFleetTurn]) {
                world.add(new SensorGhost(world, ship, parameters.duration * 1000, { turn, minSpeed: ghostFleetMinSpeed }));
            }
            return true;
        },
    },
    backlash: {
        synergy: { wants: ['ghost'] },
        play: (_world, ship) => {
            // Playing another while one lasts starts its time over, as adding an effect that's already there does.
            ship.scienceState.addEffect('backlash');
            return true;
        },
    },
    ambush: {
        synergy: { wants: ['ghost'] },
        play: (_world, ship) => {
            ship.tacticalState.addEffect('ambush');
            return true;
        },
    },
    firingSolution: {
        synergy: { wants: ['insight'] },
        play: (_world, ship, parameters) => {
            if (!ship.scienceState.spendInsight(parameters.insightCost)) {
                return false;
            }

            // Made room for in a full hand, as the engineer's Confirm Auto-destruct cards are.
            ship.tacticalState.addCard('firingSolutionShot', true);
            return true;
        },
    },
    firingSolutionShot: {
        // It's taken back as the weapon fires, though the weapon can't take another modifier.
        prime: (_world, _ship, slot, parameters) => {
            slot.adjustParameterForNextShot('accuracy', parameters.accuracyIncrease);
            return true;
        },
    },
    plottedCourse: {
        synergy: { wants: ['insight'] },
        play: (_world, ship, parameters) => {
            if (!ship.scienceState.scannedShip || !ship.scienceState.spendInsight(parameters.insightCost)) {
                return false;
            }

            ship.helmState.addCard('plottedCourseManeuver', true);
            return true;
        },
    },
    plottedCourseManeuver: {
        play: applyMotionCard,
    },
    eureka: {
        synergy: { wants: ['insight'] },
        play: (_world, ship, parameters) => {
            const science = ship.scienceState;
            const scanned = science.getScannedSystemTarget();

            // Started only once it's known that the Insight is there, and spent only if it makes a difference, as there may be as good a weak point there already.
            if (!scanned?.ship.hasVulnerabilities || science.insight < parameters.insightCost || !scanned.ship.startWeakPoint(scanned.system, parameters.damageBonus)) {
                return false;
            }

            return science.spendInsight(parameters.insightCost);
        },
    },
    predictiveModel: {
        synergy: { wants: ['insight'] },
        play: (_world, ship, parameters) => {
            const science = ship.scienceState;
            const scannedShip = science.scannedShip;

            if (!scannedShip || !science.spendInsight(parameters.insightCost)) {
                return false;
            }

            // The effect sits on the scanned ship's helm, as that's where a ship's weapon accuracy is adjusted. Playing another starts the time over.
            const helm = scannedShip.helmState;
            helm.removeEffect('predictiveModel', 'early');
            helm.adjustEffectLevel('predictiveModel', parameters.accuracyReduction);
            return true;
        },
    },
    catalyse: {
        synergy: { wants: ['particles'] },
        play: (_world, ship, parameters) => {
            const system = getScannedSystem(ship);
            const particles = system ? getParticleEffects(system) : [];

            if (!system || particles.length === 0) {
                return false;
            }

            // The damage lands before the particles go, so Antiproton Residue still adds to it.
            const damagePerEffect = parameters.damagePerEffect;
            system.applyDamage.invoke(particles.length * damagePerEffect);

            for (const particle of particles) {
                system.removeEffect(particle.type, 'early');
            }
            return true;
        },
    },
    halfLife: {
        synergy: { wants: ['particles'] },
        play: (_world, ship) => {
            const system = getScannedSystem(ship);
            if (!system) {
                return false;
            }

            // Playing another while one lasts starts its time over, as adding an effect that's already there does.
            system.addEffect('halfLife');
            return true;
        },
    },
    crossReaction: {
        synergy: { wants: ['particles'] },
        play: (_world, ship, parameters) => {
            const system = getScannedSystem(ship);
            const effectsNeeded = parameters.effectsNeeded;

            if (!system || getParticleEffects(system).length < effectsNeeded) {
                return false;
            }

            system.addEffect('crossReaction');
            return true;
        },
    },
    saturate: {
        synergy: { wants: ['particles'] },
        play: (_world, ship, parameters) => {
            const system = getScannedSystem(ship);
            if (!system) {
                return false;
            }

            // Only effects with levels can be raised. It's all of them, as levels of different effects can't be compared: 1 is a lot for Polaron Bombardment.
            let raisedAny = false;
            for (const { type, level } of getParticleEffects(system)) {
                if (isLeveledSystemEffectType(type)) {
                    system.adjustEffectLevel(type, level * (parameters.multiplier - 1));
                    raisedAny = true;
                }
            }
            return raisedAny;
        },
    },
});

/** The system that the ship's science is scanning now, on another ship, or null if it isn't scanning one. */
function getScannedSystem(ship: Ship): SystemState | null {
    const scanned = ship.scienceState.getScannedSystemTarget();
    return scanned ? scanned.ship.getSystem(scanned.system) : null;
}

/** The particle effects that are on a system now. */
function getParticleEffects(system: SystemState): SystemEffect[] {
    return system.getEffects().filter(effect => (particleEffects as readonly string[]).includes(effect.type));
}
