import { Snapshot, useRoomState } from '@colyseus/react';
import { useCallback } from 'react';
import { useDeckView } from '../features/deck/hooks/useDeckView';
import { isOutsideEncounter } from '../features/nonEncounter/isOutsideEncounter';
import { useOrders } from '../features/orders/hooks/useOrders';
import { useRewards } from '../features/rewards/hooks/useRewards';
import { useSalvage } from '../features/rewards/hooks/useSalvage';
import { useShop } from '../features/shop/hooks/useShop';
import type { Room } from '@colyseus/sdk';
import type { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { GamePhase } from 'common-data/features/sectors/types/GamePhase';
import type { SectorNodeKind } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { GameObjectInfo, PlayerShipInfo } from 'common-data/features/space/types/GameObjectInfo';
import type { GameState } from 'engine/state/GameState';

export type StationProps = {
    room: Room<unknown, GameState>;
    shipId: string;
};

/** What every crew member's station shows and does, whichever it is. Null until their ship has loaded. */
export function useStation<TRole extends CrewRoleName>({ room, shipId }: StationProps, crew: TRole) {
    const objects = useRoomState(room, state => state.objects) as Record<string, Snapshot<GameObjectInfo>>;
    const ship = objects?.[shipId] as unknown as Snapshot<PlayerShipInfo> | undefined;
    const system = ship?.[`${crew}State`];

    const phase = (useRoomState(room, state => state.phase) ?? null) as GamePhase | null;
    const encounterKind = (useRoomState(room, state => state.encounterKind) ?? null) as SectorNodeKind | null;

    const deckView = useDeckView(room, phase, encounterKind, system);
    const shop = useShop(room, encounterKind, crew, system, ship?.antimatter ?? 0);
    const orders = useOrders(room, phase, encounterKind, crew, system, ship);
    const rewards = useRewards(room, phase, encounterKind, crew, system, ship);
    const salvage = useSalvage(room, crew, ship);

    const onPause = useCallback(() => {
        room.send('pause');
    }, [room]);

    const playCard = useCallback((cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => {
        room.send('playCard', {
            cardId,
            cardType,
            targetType,
            targetId,
        });
    }, [room]);

    if (!ship || !system?.hand) {
        return null;
    }

    const headerProps = {
        onPause,
        deckSize: system.deck.length,
        deckView,
        cardGeneration: system.cardGeneration,
    };

    return {
        objects,
        ship,
        system,
        phase,
        isOutsideEncounter: isOutsideEncounter(phase, encounterKind),
        playCard,
        headerProps,
        /** For NonEncounterDisplay, which every station shows in place of its own display while outside an encounter. */
        nonEncounterProps: { crew, shop, orders, rewards, salvage, ...headerProps },
    };
}
