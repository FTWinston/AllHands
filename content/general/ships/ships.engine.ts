import { system, reactorCards, type DesignTemplate } from 'engine/campaign/shipDesigns';
import { defineDesigns, defineEngineContent } from 'engine/content/EngineContent';
import { shipsShared } from './ships.shared';

/** The original "An Enemy" ship from the old default scenario; all other designs are tweaks of it. */
export const fighterTemplate: DesignTemplate = {
    appearance: 'swallowtail-interceptor',
    // 60 shield capacity, sometimes tuned against energy weapons.
    hull: system(['hullShieldEmitter', 'hullShieldTuningEnergy', 'hullBare', 'hullShieldEmitter', 'hullShieldTuningEnergy', 'hullBare', 'hullShieldEmitter', 'hullShieldEmitter'], 0),
    // Loading a torpedo takes 3 tactical power.
    reactor: system(reactorCards(2, 'reactorPowerTactical'), 0),
    helm: system(['slowAndSteady', 'zigZag', 'strafe', 'slowAndSteady']),
    science: system(['passiveScan', 'passiveScan', 'passiveScan', 'passiveScan', 'passiveScan']),
    tactical: { ...system(['fusionTorpedo', 'lowYield', 'fullSpread']), numSlots: 1 },
    engineer: system(['auxPower', 'auxPower', 'distributePower']),
};

/** The ship designs that more than one encounter uses. */
export const designs = defineDesigns({
    harrier: {
        name: 'Harrier',
        ...fighterTemplate,
        appearance: 'dart-fighter',
        // A small shield (30), and a flimsy hull.
        hull: system(['hullShieldEmitter', 'hullShieldTuningEnergy', 'hullBare', 'hullShieldEmitter', 'hullBare'], 0),
        reactor: system(reactorCards(2, 'reactorPowerTactical', 'reactorPowerHelm'), 0),
        helm: system(['zigZag', 'strafe', 'zigZag', 'slowAndSteady']),
        tactical: { ...system(['lowYield', 'lowYield', 'fusionTorpedo']), numSlots: 1 },
        fleeThreshold: 0.4,
    },
    fighter: {
        name: 'Fighter',
        ...fighterTemplate,
        // A Plasma Torpedo rather than a Fusion Torpedo: less damage, but it irradiates the system it hits.
        tactical: { ...system(['plasmaTorpedo', 'lowYield', 'fullSpread']), numSlots: 1 },
    },
    bulwark: {
        name: 'Heavy Cruiser',
        ...fighterTemplate,
        appearance: 'hammerhead-cruiser',
        // A big shield (135), a third of it from a volatile emitter, sometimes tuned against torpedoes. Its hull (24) is enough that no single hit is likely to destroy it.
        hull: system([
            'hullShieldEmitter', 'hullVolatileEmitter', 'hullShieldTuningTorpedo', 'hullBare', 'hullBare', 'hullBare',
            'hullShieldEmitter', 'hullBare', 'hullShieldTuningTorpedo', 'hullBare', 'hullBare', 'hullShieldEmitter',
            'hullBare', 'hullBare', 'hullShieldTuningTorpedo', 'hullBare', 'hullShieldEmitter', 'hullBare',
            'hullBare', 'hullShieldEmitter', 'hullShieldTuningTorpedo', 'hullBare', 'hullBare', 'hullShieldEmitter',
        ], 0),
        reactor: system(reactorCards(2, 'reactorPowerTactical', 'reactorPowerHull', 'reactorPowerEngineer'), 0),
        // A Tetryon Pulse marks a system for its torpedoes, and a Viral Torpedo hacks the crew system it hits. Cards are first drawn in this order, so it can lock on early.
        tactical: { ...system(['fusionTorpedo', 'acquireLock', 'tetryonPulse', 'fullSpread', 'viralTorpedo', 'lowYield']), numSlots: 2 },
        engineer: system(['auxPower', 'auxPower', 'distributePower', 'auxPower']),
        fleeThreshold: 0,
    },
    flagship: {
        name: 'Flagship',
        ...fighterTemplate,
        appearance: 'manta-command-ship',
        // The biggest shield (210), with two volatile emitters, sometimes tuned against energy weapons or torpedoes. Its hull (36) can usually take one Siege Lance, but not two.
        hull: system([
            'hullShieldEmitter', 'hullVolatileEmitter', 'hullShieldTuningEnergy', 'hullBare', 'hullBare', 'hullShieldTuningTorpedo', 'hullBare', 'hullBare', 'hullShieldEmitter',
            'hullShieldEmitter', 'hullBare', 'hullShieldTuningEnergy', 'hullBare', 'hullBare', 'hullShieldTuningTorpedo', 'hullBare', 'hullBare', 'hullShieldEmitter',
            'hullShieldEmitter', 'hullVolatileEmitter', 'hullShieldTuningEnergy', 'hullBare', 'hullBare', 'hullShieldTuningTorpedo', 'hullBare', 'hullBare', 'hullShieldEmitter',
            'hullShieldEmitter', 'hullBare', 'hullShieldTuningEnergy', 'hullBare', 'hullBare', 'hullShieldTuningTorpedo', 'hullBare', 'hullBare', 'hullShieldEmitter',
        ], 0),
        reactor: system(reactorCards(3, 'reactorPowerTactical', 'reactorPowerHull', 'reactorPowerScience'), 0),
        // Cards with deflector parts have it look for weaknesses. Between them these have every part that one can name, so it can always match something. It takes 3 to 5 science power to fire.
        science: system(['passiveScan', 'coherentBeamScan', 'tetryonScan', 'phasedBurstScan', 'chronitonScan', 'passiveScan', 'invertedPulseScan', 'polaronScan', 'antiprotonScan']),
        // A Disruptor Cannon stops the system it hits drawing, and an Antiproton Beam leaves it taking more damage, for its torpedo to finish.
        // A Nanite Torpedo leaves trouble in a system's cards for later.
        tactical: { ...system(['fusionTorpedo', 'acquireLock', 'lowYield', 'disruptorCannon', 'antiprotonBeam', 'naniteTorpedo', 'fullSpread']), numSlots: 3 },
        engineer: system(['auxPower', 'auxPower', 'distributePower', 'auxPower', 'distributePower']),
        fleeThreshold: 0,
    },
    // A harrier with half the hull, and nobody aboard to think better of it.
    drone: {
        name: 'Drone',
        ...fighterTemplate,
        appearance: 'mantis-drone',
        hull: system(['hullShieldEmitter', 'hullBare', 'hullBare'], 0),
        reactor: system(reactorCards(2, 'reactorPowerTactical', 'reactorPowerHelm'), 0),
        helm: system(['zigZag', 'strafe', 'zigZag', 'slowAndSteady']),
        // More of a nuisance than a threat: a Scrambler does little damage, but shuffles the deck of the system it hits.
        tactical: { ...system(['scrambler', 'lowYield', 'fusionTorpedo']), numSlots: 1 },
        fleeThreshold: 0,
    },
});

export const shipsEngine = defineEngineContent({
    shared: shipsShared,
    designs,
});
