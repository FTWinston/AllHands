import { getShopRole } from 'common-data/features/sectors/utils/isStationKind';
import { useCallback } from 'react';
import type { ShopModel } from '../types/ShopModel';
import type { Snapshot } from '@colyseus/react';
import type { Room } from '@colyseus/sdk';
import type { SectorNodeKind } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { CrewSystemInfo } from 'common-data/features/space/types/GameObjectInfo';
import type { GameState } from 'engine/state/GameState';

/** Controls a crew member's shop. Returns null except at a shop station for their role. */
export function useShop(room: Room<unknown, GameState>, encounterKind: SectorNodeKind | null, crew: CrewRoleName, system: Snapshot<CrewSystemInfo> | undefined, antimatter: number): ShopModel | null {
    const available = getShopRole(encounterKind) === crew;

    const buyCard = useCallback((cardId: number) => {
        room.send('buyShopCard', { cardId });
    }, [room]);

    if (!available || !system || !encounterKind) {
        return null;
    }

    return {
        stationKind: encounterKind,
        cards: system.shopCards,
        antimatter,
        buyCard,
    };
}
