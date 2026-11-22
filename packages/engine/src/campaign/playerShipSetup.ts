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
        cards: ['slowAndSteady', 'zigZag', 'strafe', 'faceTarget', 'exampleNoTarget', 'sweep', 'sweep', 'slowAndSteady', 'zigZag', 'slowAndSteady'],
        maxPowerLevel: 5,
        initialHandSize: 1,
        maxDeckSize: maxCrewDeckSize,
    },
    science: {
        cards: ['passiveScan', 'phasedBurstScan', 'polaronScan', 'invertedPulseScan', 'tetryonScan', 'coherentChronitonScan'],
        maxPowerLevel: 5,
        initialHandSize: 1,
        maxDeckSize: maxCrewDeckSize,
    },
    tactical: {
        numSlots: 2,
        cards: ['phaserStrip', 'exampleEnemyTarget', 'exampleNoTarget', 'phaserCannon', 'phaserStrip', 'photonTorpedo', 'lowYield', 'highYield', 'fullSpread', 'weaponOvercharge', 'subCritical', 'rapidFire'],
        maxPowerLevel: 5,
        initialHandSize: 1,
        maxDeckSize: maxCrewDeckSize,
    },
    engineer: {
        cards: ['swapSystems', 'exampleNoTarget'],
        maxPowerLevel: 5,
        initialHandSize: 1,
        maxDeckSize: maxCrewDeckSize,
    },
};
