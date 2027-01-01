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
import { chargingModifierEvaluator, weaponLoadEvaluator, weaponModifierEvaluator } from 'engine/ai/evaluators/tactical';
import { defineEngineCards } from 'engine/content/EngineContent';
import { GameObject } from 'engine/state/GameObject';
import { cards as sharedCards } from './tacticalCards.shared';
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

/** What a shot needs to know of its weapon's parameters. Every weapon has `damage`, but the others are only there if they've been given to it. */
interface ShotParameters {
    damage: number;
    /** Given to the weapon by Disabling Shot. */
    sparesHull?: number;
    /** Worked out as the weapon fires, for an aimed shot from one that Cripple was played on (see `TacticalState.launchShot`). */
    hackSeconds?: number;
    /** Worked out as the weapon fires, for a shot that's part of an Alpha Strike: how much less of it shields absorb, in percent. */
    shieldBypassPercent?: number;
    /** Worked out as the weapon fires: 1 if it's aimed at a weak point that science's deflector opened, or else 0. */
    atWeakPoint?: number;
}

/**
 * Fire a weapon at a target, telling clients to show that. Whether it will hit is settled now, but any damage lands when the shot arrives.
 * A target that's gone by then takes no damage: the shot just carries on to where it was.
 */
function fireShot(
    world: World,
    ship: Ship,
    aimedAt: GameObject | null,
    weapon: string,
    accuracy: number,
    parameters: ShotParameters,
    traits: WeaponTrait[],
    targetSystem: ShipSystem | null,
    flightTime = 0
) {
    // A ship interposing for the target takes the shot in its place: a shot that would have hit the target hits it instead, and does damage as any hit would.
    const intercepted = aimedAt && isShip(aimedAt) ? getInterceptingShip(ship, aimedAt, world.currentTime) : null;
    const target = intercepted ?? aimedAt;

    const damageAmount = parameters.damage;
    const hits = !!target && !!damageAmount && rollToHit(world.random, accuracy);

    world.broadcastWeaponEffect({
        type: 'shot',
        weapon,
        sourceId: ship.id,
        targetId: target?.id,
        targetPosition: getTargetPosition(target, world.currentTime),
        missed: hits ? undefined : true,
        intercepted: intercepted ? true : undefined,
        startTime: world.currentTime,
    });

    if (!hits) {
        return;
    }

    const land = () => {
        if (world.objects.get(target.id) !== target) {
            return;
        }

        // The first shot to hit an open weak point does more damage, and uses it up. One that another ship took in its target's place never got there.
        const amount = parameters.atWeakPoint && targetSystem && !intercepted && isShip(target)
            ? target.hitWeakPoint(targetSystem, damageAmount)
            : damageAmount;

        // An aimed shot lands on the system aimed at. Otherwise the target decides where it lands.
        const hit: Damage = {
            amount,
            traits,
            targetSystem: targetSystem ?? undefined,
            sourceId: ship.id,
            sparesHull: !!parameters.sparesHull || undefined,
            shieldBypassPercent: parameters.shieldBypassPercent || undefined,
            hackDuration: parameters.hackSeconds ? parameters.hackSeconds * 1000 : undefined,
        };
        const damage = target.damage(hit);

        if (isShip(target)) {
            world.broadcastWeaponEffect({
                type: 'impact',
                sourceId: ship.id,
                targetId: target.id,
                damage,
                system: hit.targetSystem,
                sparedHull: hit.sparesHull,
                intercepted: intercepted ? true : undefined,
                startTime: world.currentTime,
            });
        }
    };

    if (flightTime > 0) {
        world.setTimeout(land, flightTime);
    } else {
        land();
    }
}

/** What every weapon card does in the engine: it loads with no fuss, and each shot it fires is a plain shot of the given kind. Encounters' own weapons use it too. */
export function weapon(type: WeaponSlotTargetedCardType, flightTime = 0) {
    return {
        aiEvaluator: weaponLoadEvaluator(type),
        load: () => true,
        fire: (world: World, ship: Ship, target: GameObject | null, parameters: ShotParameters, accuracy: number, weaponTraits: WeaponTrait[], targetSystem: ShipSystem | null) => {
            fireShot(world, ship, target, type, accuracy, parameters, weaponTraits, targetSystem, flightTime);
            return true;
        },
    };
}

/** A modifier that gives the weapon it's played on a trait, for as long as the weapon stays loaded. */
function addTrait(slot: WeaponSlotState, trait: WeaponTrait | 'hairTrigger' | 'rechargeable' | 'autocharging') {
    slot.card?.addTrait(trait, ExtraTraitType.RemoveOnPlay);
}

export const cards = defineEngineCards(sharedCards, {
    flare: {
        play: (_world, ship) => {
            // Launching another while one is burning starts its time over, as adding an effect that's already there does.
            ship.engineerState.getTile('tactical').addEffect('flareBurning');
            return true;
        },
    },

    // Basic weapons.
    laserArray: weapon('laserArray'),
    laserCannon: weapon('laserCannon'),
    fusionTorpedo: weapon('fusionTorpedo', projectileFlightTime),

    // Basic modifiers.
    highYield: {
        aiEvaluator: weaponModifierEvaluator('highYield'),
        prime: (_world, _ship, slot, parameters) => {
            scaleParameter(slot, 'damage', 100 + parameters.damageIncreasePercent);
            return true;
        },
    },
    precisionFocus: {
        aiEvaluator: weaponModifierEvaluator('precisionFocus'),
        prime: (_world, _ship, slot, parameters) => {
            slot.adjustParameter('accuracy', parameters.accuracyIncrease);
            return true;
        },
    },
    dynamicLensing: {
        aiEvaluator: weaponModifierEvaluator('dynamicLensing'),
        prime: (_world, _ship, slot, parameters) => {
            slot.adjustParameter('firingArc', parameters.firingArcIncrease);
            return true;
        },
    },
    extendedRange: {
        aiEvaluator: weaponModifierEvaluator('extendedRange'),
        prime: (_world, _ship, slot, parameters) => {
            slot.adjustParameter('maxRange', parameters.maxRangeIncrease);
            return true;
        },
    },
    proximityFuse: {
        aiEvaluator: weaponModifierEvaluator('proximityFuse'),
        prime: (_world, _ship, slot, parameters) => {
            slot.adjustParameter('accuracy', parameters.accuracyIncrease);
            addTrait(slot, 'blast');
            return true;
        },
    },

    // Gun Line.
    efficiency: {
        synergy: { provides: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('efficiency'),
        prime: (_world, _ship, slot, parameters) => {
            // Half, rounded up.
            scaleParameter(slot, 'chargePerShot', 50);
            scaleParameter(slot, 'damage', 100 - parameters.damageReductionPercent);
            return true;
        },
    },
    capacitorBypass: {
        synergy: { provides: ['weaponCharge'] },
        // No evaluator: the AI always loads a weapon fully before firing it, so it only spends this as charge.
        prime: (world, _ship, slot, parameters) => {
            addTrait(slot, 'hairTrigger');
            slot.receiveCharge(parameters.chargeGain, world.currentTime);
            return true;
        },
    },
    lowYield: {
        synergy: { provides: ['weaponCharge'] },
        aiEvaluator: chargingModifierEvaluator('lowYield'),
        prime: (world, _ship, slot, parameters) => {
            scaleParameter(slot, 'damage', 100 - parameters.damageReductionPercent);
            slot.adjustParameter('accuracy', parameters.accuracyIncrease);
            makeSingleShot(slot, slot.getParameter('totalCharge') - parameters.totalChargeReduction);
            slot.receiveCharge(parameters.chargeGain, world.currentTime);
            return true;
        },
    },
    // No evaluator: the AI only spends this as charge.
    powerCell: {
        synergy: { provides: ['weaponCharge'] },
        // Refused by a weapon with no room for any more.
        prime: (world, ship, slot, parameters) => {
            if (slot.receiveCharge(parameters.chargeGain, world.currentTime) <= 0) {
                return false;
            }

            ship.tacticalState.drawFromTop();
            return true;
        },
    },
    autocharge: {
        synergy: { provides: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('autocharge'),
        prime: (world, _ship, slot, parameters) => {
            addTrait(slot, 'autocharging');
            slot.startAutocharging(parameters.chargeInterval * 1000, world.currentTime);
            return true;
        },
    },
    recharge: {
        synergy: { provides: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('recharge'),
        prime: (_world, _ship, slot) => {
            addTrait(slot, 'rechargeable');
            return true;
        },
    },
    sustainedFire: {
        synergy: { wants: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('sustainedFire'),
        prime: (_world, _ship, slot) => {
            // The tactical system puts the `sustainedFire` effect on itself as the weapon fires.
            slot.adjustParameter('sustainsFire', 1);
            return true;
        },
    },
    ionicSurge: {
        synergy: { wants: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('ionicSurge'),
        prime: (_world, _ship, slot) => {
            addTrait(slot, 'overloading');
            return true;
        },
    },
    overcharge: {
        synergy: { wants: ['weaponCharge'] },
        aiEvaluator: weaponModifierEvaluator('overcharge'),
        prime: (_world, _ship, slot, parameters) => {
            // Every shot it was loaded for, as one, and twice as hard.
            const allShots = slot.getParameter('damage') * getShotsPerLoad(slot.getParameters());
            slot.adjustParameter('damage', Math.round(allShots * parameters.damageMultiplier / 100) - slot.getParameter('damage'));
            makeSingleShot(slot, slot.getParameter('totalCharge'));
            // The tactical system damages both cards as the weapon fires.
            slot.adjustParameter('damagedByFiring', 1);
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
            const target = targetId !== null && ctx.ship.knownObjects.has(targetId) ? ctx.world.objects.get(targetId) : undefined;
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
        play: (_world, ship, target, _targetSystem, parameters) => ship.tacticalState.addLock(target, parameters.lockGain),
    },
    // No evaluators for these: the AI has no use for them.
    holdFire: {
        synergy: { provides: ['lock'] },
        play: (_world, ship, target) => ship.tacticalState.holdFire(target),
    },
    paintTarget: {
        synergy: { provides: ['lock'] },
        play: (_world, ship, target) => ship.tacticalState.paintTarget(target),
    },
    calledShot: {
        synergy: { wants: ['lock'], provides: ['sabotage'] },
        // Only on the locked ship.
        play: (_world, ship, target, _targetSystem, parameters) => target?.id === ship.tacticalState.lockTargetId && ship.tacticalState.callShot(parameters.lockCost),
    },
    // No evaluator: the AI doesn't build Lock for anything but accuracy.
    focusFire: {
        synergy: { wants: ['lock'] },
        prime: (_world, _ship, slot, parameters) => {
            // The tactical system adds this much to the damage of each shot at the locked ship, per level of Lock.
            slot.adjustParameter('damagePercentPerLock', parameters.damageIncreasePercentPerLock);
            return true;
        },
    },
    alphaStrike: {
        synergy: { wants: ['lock'] },
        aiEvaluator: (card, ctx) => {
            const tactical = ctx.ship.tacticalState;
            const target = tactical.lockLevel > 0 && ctx.ship.knownObjects.has(tactical.lockTargetId) ? ctx.world.objects.get(tactical.lockTargetId) : undefined;
            if (!target) {
                return [];
            }

            // Worth it once the volley is more than a single ordinary shot: with two weapons to fire, or one and Lock built up. They only need charge for a shot.
            const solution = getFiringSolution(ctx.ship.motion, target.motion, ctx.currentTime);
            const ready = tactical.slots.filter(slot => getFiringState(solution, true, slot.charge, slot.getParameters()) === FiringState.CanFire).length;
            if (ready === 0 || (ready === 1 && tactical.lockLevel < 2)) {
                return [];
            }

            return [{
                score: 90,
                cost: card.getParameter('cost'),
                action: { kind: 'playCard', cardId: card.id, cardType: 'alphaStrike', targetType: 'enemy', targetId: target.id },
            }];
        },
        // Only on the locked ship.
        play: (_world, ship, target, _targetSystem, parameters) => {
            return target?.id === ship.tacticalState.lockTargetId && ship.tacticalState.fireVolley(parameters.damageIncreasePercentPerLock, parameters.shieldBypassPercentPerLock) > 0;
        },
    },
    fullSpread: {
        synergy: { wants: ['lock'] },
        aiEvaluator: weaponModifierEvaluator('fullSpread', 2),
        prime: (_world, _ship, slot, parameters) => {
            // One volley of several shots, loading with a few shots' worth of charge.
            const load = getChargePerShot(slot.getParameters()) * parameters.shotsCharged;
            slot.adjustParameter('accuracy', -parameters.accuracyReduction);
            slot.adjustParameter('extraShots', parameters.extraShots);
            makeSingleShot(slot, load);
            return true;
        },
    },
    phaseShift: {
        synergy: { wants: ['lock'] },
        aiEvaluator: weaponModifierEvaluator('phaseShift'),
        prime: (_world, _ship, slot, parameters) => {
            addTrait(slot, 'phasing');
            scaleParameter(slot, 'damage', 100 - parameters.damageReductionPercent);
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
        load: (_world, _ship, _slot) => {
            return true;
        },
        // Firing takes hold of the target. With its drain, the weapon then stays active, and the hold with it, until it ends (see release).
        fire: (world, ship, target, parameters) => {
            if (!isShip(target) || !engageTractorBeam(ship, target, parameters.maxRange, parameters.targetSlowdown, parameters.ownSlowdown)) {
                return false;
            }

            // Clients draw this as a beam from the ship to its target.
            world.broadcastWeaponEffect({
                type: 'shot',
                weapon: 'tractorBeam',
                sourceId: ship.id,
                targetId: target.id,
                targetPosition: getTargetPosition(target, world.currentTime),
                startTime: world.currentTime,
            });

            // A ship held steady is easy to lock onto.
            ship.tacticalState.addLock(target, parameters.lockGain);
            return true;
        },
        // The weapon stops being active once the beam has broken, or been moved onto another ship.
        holds: (_world, ship, target) => isShip(target) && isHoldingInTractorBeam(ship, target),
        release: (_world, ship, target) => {
            if (target && isShip(target)) {
                releaseTractorBeam(ship, target);
            }
        },
    },
    ionProjector: { ...weapon('ionProjector'), synergy: { provides: ['sabotage'] } },
    naniteTorpedo: { ...weapon('naniteTorpedo', projectileFlightTime), synergy: { provides: ['sabotage'] } },
    plasmaWarhead: {
        synergy: { provides: ['sabotage'] },
        aiEvaluator: weaponModifierEvaluator('plasmaWarhead'),
        prime: (_world, _ship, slot, parameters) => {
            scaleParameter(slot, 'damage', 100 - parameters.damageReductionPercent);
            addTrait(slot, 'irradiating');
            return true;
        },
    },
    // The AI doesn't play these: it doesn't aim at systems for what's on them, or look at what its science finds.
    telemetryRound: {
        synergy: { provides: ['sabotage'] },
        prime: (_world, _ship, slot) => {
            addTrait(slot, 'telemetry');
            return true;
        },
    },
    disablingShot: {
        synergy: { provides: ['sabotage'] },
        prime: (_world, _ship, slot) => {
            slot.adjustParameter('sparesHull', 1);
            addTrait(slot, 'hacking');
            return true;
        },
    },
    exploit: {
        synergy: { wants: ['sabotage'] },
        // The AI doesn't aim at systems for the effects on them, so it rates this below its other modifiers.
        aiEvaluator: weaponModifierEvaluator('exploit', -20),
        prime: (_world, _ship, slot, parameters) => {
            // The tactical system adds this to an aimed shot's damage as the weapon fires.
            slot.adjustParameter('damagePerNegativeEffect', parameters.damagePerNegativeEffect);
            return true;
        },
    },
    cripple: {
        synergy: { wants: ['sabotage'] },
        prime: (_world, _ship, slot, parameters) => {
            // The tactical system works out how long an aimed shot hacks its system for as the weapon fires, from what's wrong with it already.
            slot.adjustParameter('hackSecondsPerNegativeEffect', parameters.hackSecondsPerNegativeEffect);
            return true;
        },
    },

    // Enemy weapons. Scrambling leaves no effect on a system for anything to exploit.
    scrambler: weapon('scrambler'),
    disruptorCannon: { ...weapon('disruptorCannon'), synergy: { provides: ['sabotage'] } },
    resonanceCannon: { ...weapon('resonanceCannon'), synergy: { provides: ['sabotage'] } },
    antiprotonBeam: { ...weapon('antiprotonBeam'), synergy: { provides: ['sabotage'] } },
    tetryonPulse: { ...weapon('tetryonPulse'), synergy: { provides: ['sabotage'] } },
    gravitonLance: { ...weapon('gravitonLance'), synergy: { provides: ['sabotage'] } },
    plasmaTorpedo: { ...weapon('plasmaTorpedo', projectileFlightTime), synergy: { provides: ['sabotage'] } },
    viralTorpedo: { ...weapon('viralTorpedo', projectileFlightTime), synergy: { provides: ['sabotage'] } },
});
