import { cardDefinitions, type CardType } from '../../cards/utils/cardDefinitions';
import { getReactorCardTypeForSystem } from '../../cards/utils/getReactorCardTypeForSystem';
import { defaultMaxDeckSize } from './antimatter';
import type { PlayerShipDesign } from './playerShips';
import type { SystemSetupInfo } from '../../space/types/GameObjectInfo';
import type { CrewRoleName } from '../types/CrewRole';

/** The most cards that a crew system's deck can hold. */
export const getDeckLimit = (system: SystemSetupInfo) => system.maxDeckSize ?? defaultMaxDeckSize;

/** How much power a station has to begin with, which is how many of the reactor's cards are for it. */
export function getBasePower({ reactor }: PlayerShipDesign, role: CrewRoleName): number {
    const powerCard = getReactorCardTypeForSystem(role);
    return (reactor.cards as readonly CardType[]).filter(type => type === powerCard).length;
}

function getShieldCapacity(type: CardType): number {
    const { parameters } = cardDefinitions[type];
    return 'shieldCapacity' in parameters && typeof parameters.shieldCapacity === 'number' ? parameters.shieldCapacity : 0;
}

/** What a ship starts with, other than its crew's cards. */
export function getShipStats({ hull }: PlayerShipDesign) {
    return {
        shields: hull.cards.reduce((total, type) => total + getShieldCapacity(type), 0),
        // Each system's health is how many undamaged cards it has.
        hull: hull.cards.length,
    };
}
