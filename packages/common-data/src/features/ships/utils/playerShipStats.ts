import { cardDefinitions, type CardType } from '../../cards/utils/cardDefinitions';
import { crewRoleNames, type CrewRoleName } from '../types/CrewRole';
import { defaultMaxDeckSize } from './antimatter';
import type { SystemSetupInfo } from '../../space/types/GameObjectInfo';
import type { PlayerShipDesign } from './playerShips';

/** The reactor cards that power each crew system. A system starts with as much power as the reactor has of its card. */
const powerCards: Record<CrewRoleName, CardType> = {
    helm: 'reactorPowerHelm',
    tactical: 'reactorPowerTactical',
    science: 'reactorPowerScience',
    engineer: 'reactorPowerEngineer',
};

/** The most cards that a crew system's deck can hold. */
export const getDeckLimit = (system: SystemSetupInfo) => system.maxDeckSize ?? defaultMaxDeckSize;

/** How many cards the crew's decks start with between them, and the most they can hold. */
export function countCrewCards(design: PlayerShipDesign): { cards: number; maxCards: number } {
    const systems = crewRoleNames.map(role => design[role]);
    return {
        cards: systems.reduce((total, system) => total + system.cards.length, 0),
        maxCards: systems.reduce((total, system) => total + getDeckLimit(system), 0),
    };
}

function getShieldCapacity(type: CardType): number {
    const { parameters } = cardDefinitions[type];
    return 'shieldCapacity' in parameters && typeof parameters.shieldCapacity === 'number' ? parameters.shieldCapacity : 0;
}

/** What a ship starts with, other than its crew's cards. */
export function getShipStats({ hull, reactor, tactical }: PlayerShipDesign) {
    const getPower = (role: CrewRoleName) => (reactor.cards as CardType[]).filter(type => type === powerCards[role]).length;

    return {
        shields: hull.cards.reduce((total, type) => total + getShieldCapacity(type), 0),
        // Each system's health is how many undamaged cards it has.
        hull: hull.cards.length,
        weaponSlots: tactical.numSlots,
        power: { helm: getPower('helm'), tactical: getPower('tactical'), science: getPower('science'), engineer: getPower('engineer') } satisfies Record<CrewRoleName, number>,
    };
}
