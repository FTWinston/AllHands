import type { PlayerShipSetupInfo } from 'common-data/features/space/types/GameObjectInfo';

/** How many cards each crew station's deck can hold on the starter ship. */
const maxCrewDeckSize = 12;

export const playerShipSetup: PlayerShipSetupInfo = {
    name: 'Ship',
    position: { x: 0, y: 0, angle: 0 },
    hull: {
        // 120 shield capacity, sometimes tuned against energy weapons or torpedoes.
        cards: Array(2).fill(['hullShieldEmitter', 'hullShieldTuningEnergy', 'hullShieldEmitter', 'hullShieldEmitter', 'hullShieldEmitter', 'hullShieldTuningTorpedo']).flat(),
        maxPowerLevel: 5,
        initialHandSize: 0,
    },
    reactor: {
        cards: Array(3).fill(['reactorPowerHull', 'reactorPowerHelm', 'reactorPowerTactical', 'reactorPowerEngineer', 'reactorPowerScience', 'reactorPowerReactor']).flat(),
        maxPowerLevel: 5,
        initialHandSize: 0,
    },
    helm: {
        cards: ['slowAndSteady', 'pivot', 'strafe', 'broadside', 'zigZag', 'sweep', 'burn', 'lockOn'],
        maxPowerLevel: 5,
        initialHandSize: 1,
        maxDeckSize: maxCrewDeckSize,
    },
    science: {
        cards: ['passiveScan', 'antiprotonScan', 'polaronScan', 'tetryonScan', 'coherentBeamScan', 'phasedBurstScan', 'crossReference', 'phasedChronitonScan'],
        maxPowerLevel: 5,
        initialHandSize: 1,
        maxDeckSize: maxCrewDeckSize,
    },
    tactical: {
        numSlots: 2,
        cards: ['phaserStrip', 'phaserStrip', 'phaserCannon', 'photonTorpedo', 'efficiency', 'highYield', 'powerCell', 'acquireLock'],
        maxPowerLevel: 5,
        initialHandSize: 1,
        maxDeckSize: maxCrewDeckSize,
    },
    engineer: {
        cards: ['juryRig', 'purge', 'focusShields', 'swapSystems', 'priorityFeed', 'trickleCharge', 'redline', 'runQuiet'],
        maxPowerLevel: 5,
        initialHandSize: 1,
        maxDeckSize: maxCrewDeckSize,
    },
};
