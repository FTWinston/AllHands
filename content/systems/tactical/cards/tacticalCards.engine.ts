import { WeaponTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { WeaponSlotTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { FiringState } from 'common-data/features/space/types/FiringState';
import { projectileFlightTime } from 'common-data/features/space/types/WeaponEffect';
import { getFiringSolution } from 'common-data/features/space/utils/getFiringSolution';
import { getFiringState } from 'common-data/features/space/utils/getFiringState';
import { getChargePerShot, getShotsPerLoad } from 'common-data/features/space/utils/weaponShots';
import { getInterceptingShip } from 'content/systems/helm/effects/helmEffects.engine';
import { engageTractorBeam, isHoldingInTractorBeam, releaseTractorBeam } from 'content/systems/tactical/effects/tacticalEffects.engine';
import { effects as sharedEffects } from 'content/systems/tactical/effects/tacticalEffects.shared';
import { weaponLoadEvaluator, weaponModifierEvaluator } from 'engine/ai/evaluators/tactical';
import { defineEngineCards } from 'engine/content/EngineContent';
import { GameObject } from 'engine/state/GameObject';
import { cards as sharedCards } from './tacticalCards.shared';
import type { CardParameters } from 'common-data/features/cards/types/CardParameters';
import type { Damage } from 'common-data/features/space/types/Damage';
import type { IRandom } from 'common-data/types/IRandom';
import type { Ship } from 'engine/state/Ship';
import type { WeaponSlotState } from 'engine/state/systems/tactical/WeaponSlotState';
import type { World } from 'engine/state/World';

/** The most Lock that can be held against a ship. */
const maxLockLevel = sharedEffects.lock.maxLevel;

function isShip(object: GameObject): object is Ship {
    return 'helmState' in object;
}

/** Change how much charge each of the weapon's shots uses (at least 1), keeping the charge it takes to load the same. */
function adjustChargePerShot(slot: WeaponSlotState, adjustment: number) {
    const current = slot.getParameter('chargePerShot');
    slot.adjustParameter('chargePerShot', Math.max(1, current + adjustment) - current);
}

/** Change how much charge the weapon takes to load (at least 1), keeping the charge each shot uses the same. */
function adjustLoad(slot: WeaponSlotState, adjustment: number) {
    const current = slot.getParameter('totalCharge');
    slot.adjustParameter('totalCharge', Math.max(1, current + adjustment) - current);
}

/** Make the weapon fire a single shot, which loads with the given charge (at least 1), and uses all of it. */
function makeSingleShot(slot: WeaponSlotState, load: number) {
    const total = Math.max(1, Math.round(load));
    slot.adjustParameter('totalCharge', total - slot.getParameter('totalCharge'));
    slot.adjustParameter('chargePerShot', total - slot.getParameter('chargePerShot'));
}

/** Scale a parameter by the given percentage, to a whole number of at least 1. */
function scaleParameter(slot: WeaponSlotState, parameter: string, percent: number) {
    const current = slot.getParameter(parameter);
    slot.adjustParameter(parameter, Math.max(1, Math.round(current * percent / 100)) - current);
}

/** Whether a shot hits, given its accuracy: the chance of hitting, in percent, which already allows for the target's evasion (see `TacticalState.determineAccuracy`). */
function rollToHit(random: IRandom, accuracy: number): boolean {
    return random.getBoolean(Math.max(0, accuracy) / 100);
}

function getTargetPosition(target: GameObject | null, time: number) {
    if (!target) {
        return undefined;
    }
    const { x, y } = target.getPosition(time);
    return { x, y };
}

/**
 * Fire a weapon at a target, telling clients to show that. Whether it will hit is settled now, but any damage lands when the shot arrives.
 * A target that's gone by then takes no damage: the shot just carries on to where it was.
 */
function fireShot(
    gameState: World,
    ship: Ship,
    aimedAt: GameObject | null,
    weapon: string,
    accuracy: number,
    parameters: CardParameters,
    traits: WeaponTrait[],
    targetSystem: ShipSystem | null,
    flightTime = 0
) {
    // A ship interposing for the target takes the shot in its place: a shot that would have hit the target hits it instead, and does damage as any hit would.
    const intercepted = aimedAt && isShip(aimedAt) ? getInterceptingShip(ship, aimedAt, gameState.currentTime) : null;
    const target = intercepted ?? aimedAt;

    const damageAmount = parameters.damage;
    const hits = !!target && !!damageAmount && rollToHit(gameState.random, accuracy);

    gameState.broadcastWeaponEffect({
        type: 'shot',
        weapon,
        sourceId: ship.id,
        targetId: target?.id,
        targetPosition: getTargetPosition(target, gameState.currentTime),
        missed: hits ? undefined : true,
        intercepted: intercepted ? true : undefined,
        startTime: gameState.currentTime,
    });

    if (!hits) {
        return;
    }

    const land = () => {
        if (gameState.objects.get(target.id) !== target) {
            return;
        }

        // An aimed shot lands on the system aimed at. Otherwise the target decides where it lands.
        const hit: Damage = {
            amount: damageAmount,
            traits,
            targetSystem: targetSystem ?? undefined,
            sourceId: ship.id,
            sparesHull: !!parameters['sparesHull'] || undefined,
        };
        const damage = target.damage(hit);

        if (isShip(target)) {
            gameState.broadcastWeaponEffect({
                type: 'impact',
                sourceId: ship.id,
                targetId: target.id,
                damage,
                system: hit.targetSystem,
                intercepted: intercepted ? true : undefined,
                startTime: gameState.currentTime,
            });
        }
    };

    if (flightTime > 0) {
        gameState.setTimeout(land, flightTime);
    } else {
        land();
    }
}

/** What every weapon card does in the engine: it loads with no fuss, and each shot it fires is a plain shot of the given kind. */
function weapon(type: WeaponSlotTargetedCardType, flightTime = 0) {
    return {
        aiEvaluator: weaponLoadEvaluator(type),
        load: () => true,
        fire: (gameState: GameState, ship: Ship, target: GameObject | null, parameters: CardParameters, accuracy: number, weaponTraits: WeaponTrait[], targetSystem: ShipSystem | null) => {
            fireShot(gameState, ship, target, type, accuracy, parameters, weaponTraits, targetSystem, flightTime);
            return true;
        },
    };
}

/** A modifier that gives the weapon it's played on a trait, for as long as the weapon stays loaded. */
function addTrait(slot: WeaponSlotState, trait: WeaponTrait | 'rechargeable') {
    slot.card?.addTrait(trait, ExtraTraitType.RemoveOnPlay);
}

export const cards = defineEngineCards(sharedCards, {
    flare: {
        play: (_gameState, ship) => {
            const tactical = ship.engineerState.systems.find(tile => tile.system === 'tactical');
            if (!tactical) {
                return false;
            }

            // Launching another while one is burning starts its time over, as adding an effect that's already there does.
            tactical.addEffect('flareBurning');
            return true;
        },
    },

    // Basic weapons.
    phaserStrip: weapon('phaserStrip'),
    phaserCannon: weapon('phaserCannon'),
    photonTorpedo: weapon('photonTorpedo', projectileFlightTime),

    // Basic modifiers.
    highYield: {
        aiEvaluator: weaponModifierEvaluator('highYield'),
        prime: (_gameState, _ship, slot, parameters) => {
            slot.adjustParameter('damage', parameters.damageIncrease ?? 12);
            adjustChargePerShot(slot, parameters.chargePerShotIncrease ?? 1);
            adjustLoad(slot, parameters.loadIncrease ?? 2);
            return true;
        },
    },
    precisionFocus: {
        aiEvaluator: weaponModifierEvaluator('precisionFocus'),
        prime: (_gameState, _ship, slot, parameters) => {
            slot.adjustParameter('accuracy', parameters.accuracyIncrease ?? 20);
            return true;
        },
    },
    lensingEnhancement: {
        aiEvaluator: weaponModifierEvaluator('lensingEnhancement'),
        prime: (_gameState, _ship, slot, parameters) => {
            slot.adjustParameter('firingArc', parameters.firingArcIncrease ?? 0.5);
            return true;
        },
    },
    extendedRange: {
        aiEvaluator: weaponModifierEvaluator('extendedRange'),
        prime: (_gameState, _ship, slot, parameters) => {
            slot.adjustParameter('maxRange', parameters.maxRangeIncrease ?? 5);
            return true;
        },
    },
    proximityFuse: {
        aiEvaluator: weaponModifierEvaluator('proximityFuse'),
        prime: (_gameState, _ship, slot, parameters) => {
            slot.adjustParameter('accuracy', parameters.accuracyIncrease ?? 15);
            addTrait(slot, 'blast');
            return true;
        },
    },

    // Gun Line.
    efficiency: {
        synergy: { provides: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('efficiency'),
        prime: (_gameState, _ship, slot, parameters) => {
            adjustChargePerShot(slot, -(parameters.chargePerShotReduction ?? 1));
            return true;
        },
    },
    subCritical: {
        synergy: { provides: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('subCritical', -10),
        prime: (_gameState, _ship, slot, parameters) => {
            // About the same damage in all, spread over more shots. Rounding the charge a shot up keeps it from more than doubling them.
            const chargePerShot = slot.getParameter('chargePerShot');
            slot.adjustParameter('chargePerShot', Math.max(1, Math.ceil(chargePerShot * (parameters.chargePerShotMultiplier ?? 50) / 100)) - chargePerShot);
            scaleParameter(slot, 'damage', parameters.damageMultiplier ?? 50);
            return true;
        },
    },
    lowYield: {
        synergy: { provides: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('lowYield'),
        prime: (_gameState, _ship, slot, parameters) => {
            slot.adjustParameter('damage', -(parameters.damageReduction ?? 6));
            makeSingleShot(slot, Math.ceil(getChargePerShot(slot.getParameters()) * (parameters.loadMultiplier ?? 50) / 100));
            return true;
        },
    },
    // These two can only be spent as charge, which is all the AI does with any card it doesn't play, so they need no evaluators.
    powerCell: {
        synergy: { provides: ['weaponCharge'] },
    },
    hotSwap: {
        synergy: { provides: ['weaponCharge'] },
        // As well as its own charge, the weapon it's spent on takes all the other weapon's charge, as far as it can hold it.
        charged: (_gameState, ship, slot) => {
            const source = ship.tacticalState.getOtherLoadedSlot(slot.id);
            if (source) {
                ship.tacticalState.moveCharge(source.id, slot.id);
            }
        },
        // The AI won't empty a weapon that's loaded, as it couldn't tell whether this one would be the better to fire.
        worthSpendingOn: (ship, slot) => !ship.tacticalState.getOtherLoadedSlot(slot.id)?.hasBeenFullyCharged,
    },
    rechargeable: {
        synergy: { provides: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('rechargeable'),
        prime: (_gameState, _ship, slot) => {
            addTrait(slot, 'rechargeable');
            return true;
        },
    },
    steadyFire: {
        synergy: { wants: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('steadyFire'),
        prime: (_gameState, _ship, slot, parameters) => {
            // The tactical system adds the accuracy as the weapon fires, up to the most.
            slot.adjustParameter('accuracyPerShot', parameters.accuracyPerShot ?? 5);
            slot.adjustParameter('maxStackedAccuracy', parameters.maxStackedAccuracy ?? 20);
            return true;
        },
    },
    ionicSurge: {
        synergy: { wants: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('ionicSurge'),
        prime: (_gameState, _ship, slot) => {
            addTrait(slot, 'overloading');
            return true;
        },
    },
    weaponOvercharge: {
        synergy: { wants: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('weaponOvercharge'),
        prime: (_gameState, ship, slot, parameters) => {
            // Every shot it was loaded for, as one, and harder still.
            const allShots = slot.getParameter('damage') * getShotsPerLoad(slot.getParameters());
            slot.adjustParameter('damage', Math.round(allShots * (parameters.damageMultiplier ?? 125) / 100) - slot.getParameter('damage'));
            makeSingleShot(slot, slot.getParameter('totalCharge'));
            ship.tacticalState.adjustHealth(-(parameters.selfDamage ?? 1));
            return true;
        },
    },
    pulseArray: { ...weapon('pulseArray'), synergy: { wants: ['weaponCharge'] } },
    photonicCannon: { ...weapon('photonicCannon'), synergy: { wants: ['weaponCharge'] } },

    // Alpha Strike.
    acquireLock: {
        synergy: { provides: ['lock'] },
        aiEvaluator: (card, ctx) => {
            const targetId = ctx.blackboard.targetId;
            const target = targetId !== null && ctx.ship.knownObjects.has(targetId) ? ctx.gameState.objects.get(targetId) : undefined;
            const tactical = ctx.ship.tacticalState;
            // Not worth playing with no ship to lock, or with as much Lock on it as there can be.
            if (!targetId || !target || !isShip(target) || (tactical.lockTargetId === targetId && tactical.lockLevel >= maxLockLevel)) {
                return [];
            }

            return [{
                score: 35,
                cost: card.getParameter('cost'),
                action: { kind: 'playCard', cardId: card.id, cardType: 'acquireLock', targetType: 'enemy', targetId },
            }];
        },
        play: (_gameState, ship, target, _targetSystem, parameters) => {
            return !!target && ship.tacticalState.addLock(target, parameters.lockGain ?? 1);
        },
    },
    // No evaluators for these: the AI has no use for them.
    holdFire: {
        synergy: { provides: ['lock'] },
        play: (_gameState, ship) => ship.tacticalState.holdFire(),
    },
    paintTarget: {
        synergy: { provides: ['lock'] },
        play: (_gameState, ship, target) => !!target && ship.tacticalState.paintTarget(target),
    },
    calledShot: {
        synergy: { wants: ['lock'], provides: ['sabotage'] },
        play: (_gameState, ship, parameters) => ship.tacticalState.callShot(parameters.lockCost ?? 3),
    },
    // No evaluator: the AI doesn't build Lock for anything but accuracy.
    focusFire: {
        synergy: { wants: ['lock'] },
        prime: (_gameState, _ship, slot, parameters) => {
            // The tactical system spends all the Lock held on each shot at the locked ship, adding this to its damage per level.
            slot.adjustParameter('damagePerLockSpent', parameters.damagePerLock ?? 8);
            return true;
        },
    },
    alphaStrike: {
        synergy: { wants: ['lock'] },
        aiEvaluator: (card, ctx) => {
            const tactical = ctx.ship.tacticalState;
            const target = tactical.lockLevel > 0 && ctx.ship.knownObjects.has(tactical.lockTargetId) ? ctx.gameState.objects.get(tactical.lockTargetId) : undefined;
            if (!target) {
                return [];
            }

            // Worth it once the volley is more than a single ordinary shot: with two weapons to fire, or one and Lock built up.
            const solution = getFiringSolution(ctx.ship.motion, target.motion, ctx.currentTime);
            const ready = tactical.slots.filter(slot => getFiringState(solution, slot.hasBeenFullyCharged, slot.charge, slot.getParameters(), undefined, tactical.getAimedFor(slot, target.id)) === FiringState.CanFire).length;
            if (ready === 0 || (ready === 1 && tactical.lockLevel < 2)) {
                return [];
            }

            return [{
                score: 90,
                cost: card.getParameter('cost'),
                action: { kind: 'playCard', cardId: card.id, cardType: 'alphaStrike', targetType: 'no-target', targetId: '' },
            }];
        },
        play: (_gameState, ship, parameters) => {
            return ship.tacticalState.fireVolley(parameters.damagePerLock ?? 5) > 0;
        },
    },
    fullSpread: {
        synergy: { wants: ['lock'] },
        aiEvaluator: weaponModifierEvaluator('fullSpread', 2),
        prime: (_gameState, _ship, slot, parameters) => {
            // One volley of several shots, loading with a few shots' worth of charge.
            const load = getChargePerShot(slot.getParameters()) * (parameters.loadMultiplier ?? 250) / 100;
            slot.adjustParameter('damage', -(parameters.damageReduction ?? 4));
            slot.adjustParameter('accuracy', -(parameters.accuracyReduction ?? 15));
            slot.adjustParameter('extraShots', parameters.extraShots ?? 2);
            makeSingleShot(slot, load);
            return true;
        },
    },
    phaseShift: {
        synergy: { wants: ['lock'] },
        aiEvaluator: weaponModifierEvaluator('phaseShift'),
        prime: (_gameState, _ship, slot, parameters) => {
            addTrait(slot, 'phasing');
            adjustChargePerShot(slot, parameters.chargePerShotIncrease ?? 1);
            return true;
        },
    },
    quantumTorpedo: { ...weapon('quantumTorpedo', projectileFlightTime), synergy: { wants: ['lock'] } },
    siegeLance: { ...weapon('siegeLance'), synergy: { wants: ['lock'] } },

    // Saboteur.
    tractorBeam: {
        // It does no damage, so the AI rates it below its weapons that do. It fires it once, and only to set up another weapon's shot.
        aiEvaluator: weaponLoadEvaluator('tractorBeam', -10),
        synergy: { provides: ['sabotage'], wants: ['weaponCharge'] },
        load: (_gameState, _ship, _slot) => {
            return true;
        },
        // Firing takes hold of the target. With its drain, the weapon then stays active, and the hold with it, until it ends (see release).
        fire: (gameState, ship, target, parameters) => {
            if (!isShip(target) || !engageTractorBeam(ship, target, parameters.maxRange ?? 8, parameters.targetSlowdown ?? 60, parameters.ownSlowdown ?? 25)) {
                return false;
            }

            // Clients draw this as a beam from the ship to its target.
            gameState.broadcastWeaponEffect({
                type: 'shot',
                weapon: 'tractorBeam',
                sourceId: ship.id,
                targetId: target.id,
                targetPosition: getTargetPosition(target, gameState.currentTime),
                startTime: gameState.currentTime,
            });

            // A ship held steady is easy to lock onto.
            ship.tacticalState.addLock(target, parameters.lockGain ?? 1);
            return true;
        },
        // The weapon stops being active once the beam has broken, or been moved onto another ship.
        holds: (_gameState, ship, target) => isShip(target) && isHoldingInTractorBeam(ship, target),
        release: (_gameState, ship, target) => {
            if (target && isShip(target)) {
                releaseTractorBeam(ship, target);
            }
        },
    },
    ionProjector: { ...weapon('ionProjector'), synergy: { provides: ['sabotage'] } },
    scrambler: { ...weapon('scrambler'), synergy: { provides: ['sabotage'] } },
    logicBomb: { ...weapon('logicBomb', projectileFlightTime), synergy: { provides: ['sabotage'] } },
    plasmaWarhead: {
        synergy: { provides: ['sabotage'] },
        aiEvaluator: weaponModifierEvaluator('plasmaWarhead'),
        prime: (_gameState, _ship, slot, parameters) => {
            scaleParameter(slot, 'damage', parameters.damageMultiplier ?? 50);
            addTrait(slot, 'irradiating');
            return true;
        },
    },
    // The AI doesn't play these: it doesn't aim at systems for what's on them, or look at what its science finds.
    telemetryRound: {
        synergy: { provides: ['sabotage'] },
        prime: (_gameState, _ship, slot) => {
            addTrait(slot, 'telemetry');
            return true;
        },
    },
    disablingShot: {
        synergy: { provides: ['sabotage'] },
        prime: (_gameState, _ship, slot) => {
            slot.adjustParameter('sparesHull', 1);
            addTrait(slot, 'hacking');
            return true;
        },
    },
    exploit: {
        synergy: { wants: ['sabotage'] },
        // The AI doesn't aim at systems for the effects on them, so it rates this below its other modifiers.
        aiEvaluator: weaponModifierEvaluator('exploit', -20),
        prime: (_gameState, _ship, slot, parameters) => {
            // The tactical system adds this to an aimed shot's damage as the weapon fires.
            slot.adjustParameter('damagePerNegativeEffect', parameters.damagePerNegativeEffect ?? 6);
            return true;
        },
    },
    cripple: {
        synergy: { wants: ['sabotage'] },
        prime: (_gameState, _ship, slot, parameters) => {
            // The tactical system hacks an aimed shot's system, as the weapon fires, if there's enough wrong with it already.
            slot.adjustParameter('negativeEffectsToHack', parameters.negativeEffectsToHack ?? 2);
            return true;
        },
    },

    // Enemy weapons.
    disruptorCannon: { ...weapon('disruptorCannon'), synergy: { provides: ['sabotage'] } },
    resonanceCannon: { ...weapon('resonanceCannon'), synergy: { provides: ['sabotage'] } },
    antiprotonBeam: { ...weapon('antiprotonBeam'), synergy: { provides: ['sabotage'] } },
    tetryonPulse: { ...weapon('tetryonPulse'), synergy: { provides: ['sabotage'] } },
    gravitonLance: { ...weapon('gravitonLance'), synergy: { provides: ['sabotage'] } },
    plasmaTorpedo: { ...weapon('plasmaTorpedo', projectileFlightTime), synergy: { provides: ['sabotage'] } },
    viralTorpedo: { ...weapon('viralTorpedo', projectileFlightTime), synergy: { provides: ['sabotage'] } },
});
