import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { isLeveledSystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { distance } from 'common-data/features/space/utils/vectors';
import { particleEffects } from 'content/systems/science/effects/scienceEffects.shared';
import { scanEvaluator } from 'engine/ai/evaluators/science';
import { applyMotionCard } from 'engine/cards/applyMotionCard';
import { defineEngineCards } from 'engine/content/EngineContent';
import { SensorGhost } from 'engine/state/SensorGhost';
import { Ship } from 'engine/state/Ship';
import { cards as sharedCards } from './scienceCards.shared';
import type { SystemEffect } from 'engine/state/systems/engineer/SystemEffect';
import type { SystemState } from 'engine/state/systems/SystemState';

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
        aiEvaluator: scanEvaluator,
        scan: (_world, _ship, target, _targetSystem, parameters) => {
            target.hullState.scrambleShields(parameters.scrambleCards);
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
        scan: (world, ship, target, _targetSystem, parameters) => {
            ship.scienceState.identifyAllSystems(target);

            // Loud: every hostile ship within range, whether or not it could sense this one before, knows where it is for a while.
            const range = parameters.range;
            const duration = parameters.duration * 1000;
            const position = ship.getPosition(world.currentTime);

            for (const other of world.objects.values()) {
                if (other instanceof Ship && other !== ship
                    && world.factionRegistry.areHostile(ship, other)
                    && distance(position, other.getPosition(world.currentTime)) <= range) {
                    other.revealObject(ship.id, duration);
                }
            }
            return true;
        },
    },
    passiveListen: {
        aiEvaluator: scanEvaluator,
    },
    jam: {
        play: (_world, ship) => {
            // Playing another while one lasts starts its time over, as adding an effect that's already there does.
            ship.scienceState.addEffect('jammed');
            return true;
        },
    },
    sensorGhost: {
        play: (world, ship, parameters) => {
            // The ghost is left where the ship is, and flies on the way the ship is going now, which the ship is free to change.
            world.add(new SensorGhost(world, ship, parameters.duration * 1000));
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

            // Only effects with levels can be raised. Of those, it's the one with the highest level that is.
            const [particle] = getParticleEffects(system)
                .filter(effect => isLeveledSystemEffectType(effect.type))
                .sort((a, b) => b.level - a.level);

            if (!particle || !isLeveledSystemEffectType(particle.type)) {
                return false;
            }

            const multiplier = parameters.multiplier;
            system.adjustEffectLevel(particle.type, Math.min(particle.level * multiplier, maxEffectLevel) - particle.level);
            return true;
        },
    },
});

/** The most that an effect's level can hold. */
const maxEffectLevel = 255;

/** The system that the ship's science is scanning now, on another ship, or null if it isn't scanning one. */
function getScannedSystem(ship: Ship): SystemState | null {
    const scanned = ship.scienceState.getScannedSystemTarget();
    return scanned ? scanned.ship.getSystem(scanned.system) : null;
}

/** The particle effects that are on a system now. */
function getParticleEffects(system: SystemState): SystemEffect[] {
    return system.getEffects().filter(effect => (particleEffects as readonly string[]).includes(effect.type));
}
