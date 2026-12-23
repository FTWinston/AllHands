import { crewRoleNames } from '../types/CrewRole';
import { defaultMaxDeckSize } from './antimatter';
import type { PlayerShipSetupInfo } from '../../space/types/GameObjectInfo';

/** A ship that a crew can start with: the cards in each system's deck, and the most that it can hold (see `SystemSetupInfo.maxDeckSize`). */
export type PlayerShipDesign = Omit<PlayerShipSetupInfo, 'name' | 'position'> & {
    /** What this kind of ship is called, when choosing one. */
    label: string;
};

const designs = {
    standard: {
        label: 'Standard',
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
            cards: ['passiveScan', 'antiprotonScan', 'polaronScan', 'tetryonScan', 'coherentBeamScan', 'phasedBurstScan', 'crossReference', 'phasedChronitonScan'],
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

/** How many cards the crew's decks start with between them, and the most they can hold. */
export function countCrewCards(design: PlayerShipDesign): { cards: number; maxCards: number } {
    const systems = crewRoleNames.map(role => design[role]);
    return {
        cards: systems.reduce((total, system) => total + system.cards.length, 0),
        maxCards: systems.reduce((total, system) => total + (system.maxDeckSize ?? defaultMaxDeckSize), 0),
    };
}
