import type { CardType } from './cardDefinitions';
import type { ShipSystem } from '../../ships/types/ShipSystem';

/** The reactor card that powers a system, which starts with as much power as the reactor has of them. */
export function getReactorCardTypeForSystem(system: ShipSystem): CardType {
    switch (system) {
        case 'hull':
            return 'reactorPowerHull';
        case 'reactor':
            return 'reactorPowerReactor';
        case 'helm':
            return 'reactorPowerHelm';
        case 'tactical':
            return 'reactorPowerTactical';
        case 'science':
            return 'reactorPowerScience';
        case 'engineer':
            return 'reactorPowerEngineer';
        default:
            throw new Error(`Unknown system: ${system}`);
    }
}
