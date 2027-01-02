import type { PlayerShipSetupInfo } from '../../space/types/GameObjectInfo';

/** A ship that a crew can start with: how it looks, the cards in each system's deck, and the most that it can hold (see `SystemSetupInfo.maxDeckSize`). */
export type PlayerShipDesign = Omit<PlayerShipSetupInfo, 'name' | 'position'> & {
    /** What this kind of ship is called, when choosing one. */
    label: string;
    /** What sets it apart, in a word or two. */
    summary: string;
    /** A line or two about how it plays. */
    description: string;
};

const designs = {
    standard: {
        label: 'Standard',
        summary: 'Balanced',
        description: 'A ship that gives equal priority to each of its crew roles, suitable for all play styles.',
        appearance: 'chevron',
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
        },
        science: {
            // Passive Scan is the only one of these scans that needs just 1 power, so the only one that science can play while it's running quiet (see the Quiet Running encounter).
            cards: ['jam', 'passiveScan', 'antiprotonScan', 'polaronScan', 'tetryonScan', 'coherentBeamScan', 'phasedBurstScan', 'invertedPulseScan', 'phasedChronitonScan', 'firingSolution'],
            maxPowerLevel: 5,
            initialHandSize: 1,
        },
        tactical: {
            numSlots: 2,
            cards: ['laserArray', 'laserArray', 'laserCannon', 'fusionTorpedo', 'efficiency', 'highYield', 'powerCell', 'acquireLock'],
            maxPowerLevel: 5,
            initialHandSize: 1,
        },
        engineer: {
            cards: ['juryRig', 'purge', 'focusShields', 'swapSystems', 'priorityFeed', 'trickleCharge', 'redline', 'runQuiet'],
            maxPowerLevel: 5,
            initialHandSize: 1,
        },
    },
} satisfies Record<string, PlayerShipDesign>;

export type PlayerShipType = keyof typeof designs;

/** Every ship that a crew can choose to start with. */
export const playerShips: Readonly<Record<PlayerShipType, PlayerShipDesign>> = designs;

export const playerShipTypes = Object.keys(playerShips) as readonly PlayerShipType[];

export const defaultPlayerShip: PlayerShipType = 'standard';

export const isPlayerShipType = (value: unknown): value is PlayerShipType => typeof value === 'string' && Object.hasOwn(playerShips, value);
