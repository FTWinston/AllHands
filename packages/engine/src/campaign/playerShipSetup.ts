import { defaultPlayerShip, playerShips, type PlayerShipType } from 'common-data/features/ships/utils/playerShips';
import type { PlayerShipSetupInfo } from 'common-data/features/space/types/GameObjectInfo';

/** Where a crew's ship is at the start of each encounter. */
export const playerStartPosition: PlayerShipSetupInfo['position'] = { x: 0, y: 0, angle: 0 };

/** Sets up the kind of ship that a crew chose to start with. */
export const getPlayerShipSetup = (type: PlayerShipType): PlayerShipSetupInfo => {
    const { label: _label, description: _description, ...setup } = playerShips[type];
    return { name: 'Ship', position: playerStartPosition, ...setup };
};

/** The ship a crew has unless they choose another. */
export const playerShipSetup = getPlayerShipSetup(defaultPlayerShip);
