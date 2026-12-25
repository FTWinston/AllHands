import { useRoomState, type Snapshot } from '@colyseus/react';
import type { StationProps } from './useStation';
import type { FactionRelationshipMap, PlayerShipInfo, RelationshipViewer } from 'common-data/features/space/types/GameObjectInfo';

/** Whose side a station sees everything else from: its own ship's. */
export function useViewer({ room, shipId }: StationProps, ship: Snapshot<PlayerShipInfo> | undefined): RelationshipViewer {
    const factions = useRoomState(room, state => state.factions) as Record<string, { relations: FactionRelationshipMap }>;
    const faction = ship?.faction ?? null;

    return {
        shipId,
        faction,
        relations: faction ? factions?.[faction]?.relations ?? null : null,
    };
}
