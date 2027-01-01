import { defineCards } from 'common-data/content/SharedContent';
import { calledShotDuration, flareDuration, holdFireDuration, holdFireLockGain, paintTargetDuration, paintTargetInterval, paintTargetLockGain, restrainedSlowdown, sustainedFireAccuracy, sustainedFireDuration } from 'content/systems/tactical/effects/tacticalEffects.shared';

// Every weapon loads with its totalCharge, and each shot uses its chargePerShot, so a full load fires as many shots as that fits, with any charge left over spare.
// A weapon that only fires one shot has a point of charge to spare (the Siege Lance, which is slow to aim, has two), so it can wait for a shot a little longer before it loses enough charge to be used up.
export const cards = defineCards({
    flare: {
        targetType: 'no-target',
        system: 'tactical',
        // Only Quiet Running deals it, as it does nothing anywhere else.
        encounterOnly: true,
        parameters: { cost: 2, duration: flareDuration / 1000 },
    },

    // Basic weapons: the starter deck's, and what most enemies carry.
    laserArray: {
        targetType: 'weapon-slot',
        system: 'tactical',
        traits: ['energyWeapon'],
        parameters: { cost: 2, totalCharge: 4, chargePerShot: 2, maxRange: 6, firingArc: 2.36, damage: 12 },
    },
    laserCannon: {
        targetType: 'weapon-slot',
        system: 'tactical',
        traits: ['energyWeapon'],
        parameters: { cost: 3, totalCharge: 8, chargePerShot: 2, maxRange: 10, firingArc: 0.6, damage: 15 },
    },
    fusionTorpedo: {
        targetType: 'weapon-slot',
        system: 'tactical',
        traits: ['torpedoWeapon'],
        parameters: { cost: 3, totalCharge: 4, chargePerShot: 3, maxRange: 20, firingArc: 0.5, damage: 40 },
    },

    // Basic modifiers: stat changes that suit any style. What makes a weapon stronger or weaker overall is a percentage, on these and any other modifier, so it means the same to every weapon.
    // What's added per hit for something wrong with the target, such as Exploit's damage for each negative effect, is a fixed amount, which favours weapons with lots of light shots.
    // High Yield and Proximity Fuse are only for torpedoes, and Dynamic Lensing only for energy weapons: on any other weapon, they can only be spent as charge.
    highYield: {
        targetType: 'weapon',
        system: 'tactical',
        requiredWeaponTrait: 'torpedoWeapon',
        parameters: { cost: 2, damageIncreasePercent: 30 },
    },
    precisionFocus: {
        targetType: 'weapon',
        system: 'tactical',
        parameters: { cost: 3, accuracyIncrease: 30 },
    },
    dynamicLensing: {
        targetType: 'weapon',
        system: 'tactical',
        requiredWeaponTrait: 'energyWeapon',
        // 40 degrees on each side, as its card says.
        parameters: { cost: 2, firingArcIncrease: 0.7 },
    },
    extendedRange: {
        targetType: 'weapon',
        system: 'tactical',
        // 6 cells. Enough to give a Laser Cannon a torpedo's range, so it's worth taking over a modifier that adds damage.
        parameters: { cost: 2, maxRangeIncrease: 10 },
    },
    proximityFuse: {
        targetType: 'weapon',
        system: 'tactical',
        requiredWeaponTrait: 'torpedoWeapon',
        traits: ['blast'],
        parameters: { cost: 3, accuracyIncrease: 15 },
    },

    // Gun Line: keep weapons loaded and firing.
    efficiency: {
        targetType: 'weapon',
        system: 'tactical',
        // Not for a weapon whose shots use as little charge as they can already, such as a Pulse Array, as there's nothing to halve.
        minChargePerShot: 2,
        // Shots use half the charge (rounded up), so every other weapon fires more of them, but each is this much weaker (in percent).
        parameters: { cost: 2, damageReductionPercent: 25 },
    },
    // Two ways to get a shot off sooner: Capacitor Bypass for energy weapons, and Low Yield for torpedoes.
    capacitorBypass: {
        targetType: 'weapon',
        system: 'tactical',
        requiredWeaponTrait: 'energyWeapon',
        traits: ['hairTrigger'],
        // Enough for most weapons to fire a shot straight away.
        parameters: { cost: 1, chargeGain: 2 },
    },
    lowYield: {
        targetType: 'weapon',
        system: 'tactical',
        requiredWeaponTrait: 'torpedoWeapon',
        // It loads with this much less charge, and gains some at once: all that an ordinary torpedo then needs, but not one as heavy as a Quantum Torpedo.
        // It does this much less damage (in percent), but is more accurate, which makes up for that against a ship that's dodging: one for nimble targets, where High Yield is for big ones.
        parameters: { cost: 1, totalChargeReduction: 3, chargeGain: 1, accuracyIncrease: 25, damageReductionPercent: 25 },
    },
    // As a modifier, a weapon gains much more charge than the card costs, and the card replaces itself. On a meter, it's only worth its cost, like any other.
    powerCell: {
        targetType: 'weapon',
        system: 'tactical',
        parameters: { cost: 1, chargeGain: 3 },
    },
    // The weapon charges itself, slowly: more charge in all than Power Cell, for a big weapon, but it takes a while.
    autocharge: {
        targetType: 'weapon',
        system: 'tactical',
        traits: ['autocharging'],
        parameters: { cost: 2, chargeInterval: 4 },
    },
    // The weapon can be loaded a second time, rather than being discarded once it's used up.
    recharge: {
        targetType: 'weapon',
        system: 'tactical',
        // Not for a weapon that can already be recharged, such as a Photonic Cannon, as it would gain nothing.
        refusedWeaponTrait: 'rechargeable',
        traits: ['rechargeable'],
        parameters: { cost: 1 },
    },
    sustainedFire: {
        targetType: 'weapon',
        rarity: 'uncommon',
        system: 'tactical',
        // Its shots make every weapon more accurate (see the `sustainedFire` effect).
        parameters: { cost: 2, accuracyIncrease: sustainedFireAccuracy, duration: sustainedFireDuration / 1000 },
    },
    ionicSurge: {
        targetType: 'weapon',
        system: 'tactical',
        traits: ['overloading'],
        parameters: { cost: 2 },
    },
    overcharge: {
        targetType: 'weapon',
        rarity: 'uncommon',
        system: 'tactical',
        // There's nothing to combine for a weapon that fires a single shot, such as a torpedo or a Siege Lance.
        minShotsPerLoad: 2,
        // All its shots go into one, doing this much of their damage (in percent). Firing it damages both the weapon's card and this one.
        parameters: { cost: 4, damageMultiplier: 200 },
    },
    pulseArray: {
        targetType: 'weapon-slot',
        rarity: 'uncommon',
        system: 'tactical',
        traits: ['energyWeapon', 'jolting'],
        parameters: { cost: 3, totalCharge: 6, chargePerShot: 1, maxRange: 8, firingArc: 2, damage: 7 },
    },
    photonicCannon: {
        targetType: 'weapon-slot',
        rarity: 'rare',
        system: 'tactical',
        traits: ['energyWeapon', 'rechargeable'],
        // No better than a basic weapon for its first load: it gets ahead by being charged a second time.
        parameters: { cost: 5, totalCharge: 9, chargePerShot: 3, maxRange: 15, firingArc: 0.5, damage: 25 },
    },

    // Alpha Strike: build Lock on one ship, towards one volley. Each is played on the ship it locks, or on the one that's locked, or can be spent as charge, as all of tactical's cards can.
    acquireLock: {
        targetType: 'enemy',
        system: 'tactical',
        parameters: { cost: 1, lockGain: 1 },
    },
    holdFire: {
        targetType: 'enemy',
        system: 'tactical',
        parameters: { cost: 2, duration: holdFireDuration / 1000, lockGain: holdFireLockGain },
    },
    paintTarget: {
        targetType: 'enemy',
        system: 'tactical',
        parameters: { cost: 3, duration: paintTargetDuration / 1000, interval: paintTargetInterval / 1000, lockGain: paintTargetLockGain },
    },
    calledShot: {
        targetType: 'enemy',
        rarity: 'uncommon',
        system: 'tactical',
        parameters: { cost: 2, lockCost: 1, duration: calledShotDuration / 1000 },
    },
    focusFire: {
        targetType: 'weapon',
        rarity: 'uncommon',
        system: 'tactical',
        // Each shot at the locked ship does this much more damage (in percent) per level of Lock, without spending any: as good as High Yield with 2 levels, on any weapon.
        parameters: { cost: 2, damageIncreasePercentPerLock: 15 },
    },
    alphaStrike: {
        targetType: 'enemy',
        rarity: 'rare',
        system: 'tactical',
        // Every shot does this much more damage (in percent) per level of Lock, so twice as much with all the Lock there can be. Weapons fire whatever they have charge for, full or not.
        // Shields also absorb this much less of them (in percent) per level. That's what makes it worth saving up for against a big ship, which is mostly shield.
        parameters: { cost: 3, damageIncreasePercentPerLock: 20, shieldBypassPercentPerLock: 15 },
    },
    fullSpread: {
        targetType: 'weapon',
        rarity: 'uncommon',
        system: 'tactical',
        // One volley of 1 + extraShots shots, which loads with the charge of this many. Lock makes up for the accuracy it costs.
        parameters: { cost: 4, accuracyReduction: 25, extraShots: 2, shotsCharged: 2 },
    },
    phaseShift: {
        targetType: 'weapon',
        system: 'tactical',
        // Not for a weapon that's phasing already, as it would only do less damage.
        refusedWeaponTrait: 'phasing',
        traits: ['phasing'],
        parameters: { cost: 2, damageReductionPercent: 25 },
    },
    quantumTorpedo: {
        targetType: 'weapon-slot',
        rarity: 'uncommon',
        system: 'tactical',
        traits: ['torpedoWeapon', 'phasing'],
        parameters: { cost: 4, totalCharge: 6, chargePerShot: 5, maxRange: 15, firingArc: 0.5, damage: 50 },
    },
    siegeLance: {
        targetType: 'weapon-slot',
        rarity: 'rare',
        system: 'tactical',
        // Cumbersome: once fired, it aims for 2s before it shoots, and its target has to stay in its arc.
        traits: ['energyWeapon', 'cumbersome', 'phasing'],
        parameters: { cost: 5, totalCharge: 12, chargePerShot: 10, maxRange: 18, firingArc: 0.4, damage: 90 },
    },

    // Saboteur: shots that leave something behind on the target, for others to exploit.
    tractorBeam: {
        targetType: 'weapon-slot',
        rarity: 'uncommon',
        system: 'tactical',
        traits: ['energised'],
        parameters: {
            cost: 3,
            // Loaded fully charged, and once fired, held for as long as it has charge, losing a point a second: about 8s from full, longer for every card fed onto its meter.
            totalCharge: 8,
            chargePerShot: 1,
            drainPerSecond: 1,
            maxRange: 8,
            firingArc: 1.5,
            // It holds rather than harms.
            damage: 0,
            targetSlowdown: restrainedSlowdown,
            ownSlowdown: 25,
            lockGain: 1,
        },
    },
    ionProjector: {
        targetType: 'weapon-slot',
        rarity: 'uncommon',
        system: 'tactical',
        traits: ['energyWeapon', 'draining'],
        parameters: { cost: 3, totalCharge: 6, chargePerShot: 3, maxRange: 10, firingArc: 1, damage: 12 },
    },
    naniteTorpedo: {
        targetType: 'weapon-slot',
        rarity: 'uncommon',
        system: 'tactical',
        traits: ['torpedoWeapon', 'disrupting', 'glitching'],
        parameters: { cost: 3, totalCharge: 4, chargePerShot: 3, maxRange: 15, firingArc: 0.5, damage: 20 },
    },
    plasmaWarhead: {
        targetType: 'weapon',
        system: 'tactical',
        requiredWeaponTrait: 'torpedoWeapon',
        traits: ['irradiating'],
        parameters: { cost: 2, damageReductionPercent: 25 },
    },
    telemetryRound: {
        targetType: 'weapon',
        system: 'tactical',
        traits: ['telemetry'],
        parameters: { cost: 1 },
    },
    disablingShot: {
        targetType: 'weapon',
        rarity: 'uncommon',
        system: 'tactical',
        // Not for a weapon with lots of light shots, such as a Pulse Array, which could keep a system hacked for most of a fight.
        minChargePerShot: 2,
        traits: ['hacking'],
        parameters: { cost: 2 },
    },
    exploit: {
        targetType: 'weapon',
        rarity: 'uncommon',
        system: 'tactical',
        parameters: { cost: 2, damagePerNegativeEffect: 6 },
    },
    cripple: {
        targetType: 'weapon',
        rarity: 'uncommon',
        system: 'tactical',
        // As for Disabling Shot.
        minChargePerShot: 2,
        // An aimed hit hacks the system for this long for each negative effect on it, which include being hacked already.
        parameters: { cost: 2, hackSecondsPerNegativeEffect: 4 },
    },

    // Enemy weapons: each does something in particular to the system it hits. Only enemy ships carry them, so shops never offer them.
    scrambler: {
        targetType: 'weapon-slot',
        system: 'tactical',
        // Shuffling an AI ship's deck makes no difference to it.
        enemyOnly: true,
        traits: ['energyWeapon', 'scrambling'],
        parameters: { cost: 3, totalCharge: 4, chargePerShot: 2, maxRange: 10, firingArc: 1, damage: 10 },
    },
    disruptorCannon: {
        targetType: 'weapon-slot',
        system: 'tactical',
        enemyOnly: true,
        traits: ['energyWeapon', 'disrupting'],
        parameters: { cost: 3, totalCharge: 8, chargePerShot: 2, maxRange: 10, firingArc: 1, damage: 12 },
    },
    resonanceCannon: {
        targetType: 'weapon-slot',
        system: 'tactical',
        enemyOnly: true,
        traits: ['energyWeapon', 'resonating'],
        parameters: { cost: 3, totalCharge: 6, chargePerShot: 3, maxRange: 8, firingArc: 1.5, damage: 12 },
    },
    antiprotonBeam: {
        targetType: 'weapon-slot',
        system: 'tactical',
        enemyOnly: true,
        traits: ['energyWeapon', 'fracturing'],
        parameters: { cost: 3, totalCharge: 6, chargePerShot: 2, maxRange: 12, firingArc: 0.75, damage: 12 },
    },
    tetryonPulse: {
        targetType: 'weapon-slot',
        system: 'tactical',
        enemyOnly: true,
        traits: ['energyWeapon', 'marking'],
        parameters: { cost: 2, totalCharge: 6, chargePerShot: 2, maxRange: 8, firingArc: 2, damage: 8 },
    },
    gravitonLance: {
        targetType: 'weapon-slot',
        system: 'tactical',
        enemyOnly: true,
        traits: ['energyWeapon', 'ensnaring'],
        parameters: { cost: 3, totalCharge: 6, chargePerShot: 3, maxRange: 18, firingArc: 0.5, damage: 14 },
    },
    plasmaTorpedo: {
        targetType: 'weapon-slot',
        system: 'tactical',
        enemyOnly: true,
        traits: ['torpedoWeapon', 'irradiating'],
        parameters: { cost: 3, totalCharge: 4, chargePerShot: 3, maxRange: 18, firingArc: 0.5, damage: 30 },
    },
    viralTorpedo: {
        targetType: 'weapon-slot',
        system: 'tactical',
        enemyOnly: true,
        traits: ['torpedoWeapon', 'hacking'],
        parameters: { cost: 3, totalCharge: 4, chargePerShot: 3, maxRange: 15, firingArc: 0.5, damage: 20 },
    },
});
