import { Snapshot, useRoomState } from '@colyseus/react';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { FactionRelationshipMap, GameObjectInfo, RelationshipViewer, PlayerShipInfo, TacticalSystemInfo } from 'common-data/features/space/types/GameObjectInfo';
import { useCallback } from 'react';
import { useStableOrderedTargets } from 'src/hooks/useStableOrderedTargets';
import { useDeckView } from '../deck/hooks/useDeckView';
import { NonEncounterDisplay } from '../nonEncounter/components/NonEncounterDisplay';
import { isOutsideEncounter } from '../nonEncounter/isOutsideEncounter';
import { useOrders } from '../orders/hooks/useOrders';
import { useRewards } from '../rewards/hooks/useRewards';
import { useSalvage } from '../rewards/hooks/useSalvage';
import { useShop } from '../shop/hooks/useShop';
import { CommsPrompt } from './components/CommsPrompt';
import { SectorMessagePrompt } from './components/SectorMessagePrompt';
import { TacticalDisplay } from './components/TacticalDisplay';
import { useShotResults } from './hooks/useShotResults';
import type { Room } from '@colyseus/sdk';
import type { GamePhase } from 'common-data/features/sectors/types/GamePhase';
import type { PromptInfo } from 'common-data/features/sectors/types/PromptInfo';
import type { SectorMessageInfo } from 'common-data/features/sectors/types/SectorMessageInfo';
import type { SectorNodeKind } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { GameState } from 'engine/state/GameState';

type Props = {
    room: Room<unknown, GameState>;
    shipId: string;
};

export const Tactical = (props: Props) => {
    const objects = useRoomState(props.room, state => state.objects) as Record<string, Snapshot<GameObjectInfo>>;
    const factions = useRoomState(props.room, state => state.factions) as Record<string, { relations: FactionRelationshipMap }>;
    const localShip = objects?.[props.shipId] as unknown as Snapshot<PlayerShipInfo>;
    const targets = useStableOrderedTargets(objects, localShip);
    const phase = (useRoomState(props.room, state => state.phase) ?? null) as GamePhase | null;
    const encounterKind = (useRoomState(props.room, state => state.encounterKind) ?? null) as SectorNodeKind | null;
    const deckView = useDeckView(props.room, localShip?.tacticalState);
    const shop = useShop(props.room, 'tactical', localShip?.tacticalState, localShip?.antimatter ?? 0);
    const orders = useOrders(props.room, 'tactical', localShip?.tacticalState, localShip);
    const rewards = useRewards(props.room, 'tactical', localShip?.tacticalState, localShip);
    const salvage = useSalvage(props.room, 'tactical', localShip);
    const message = (useRoomState(props.room, state => state.message) ?? null) as unknown as SectorMessageInfo | null;
    // Dismissing the sector intro fades the screen out, and by then it has been answered.
    const isChangingScene = useRoomState(props.room, state => state.sceneChange) != null;
    const shotResults = useShotResults(props.room, props.shipId);
    const prompt = (localShip?.comms?.prompt ?? null) as unknown as PromptInfo | null;

    const answerPrompt = useCallback((optionId: string) => {
        props.room.send('answerPrompt', { optionId });
    }, [props.room]);
    const dismissMessage = useCallback(() => {
        props.room.send('dismissMessage');
    }, [props.room]);
    const pause = useCallback(() => {
        props.room.send('pause');
    }, [props.room]);

    const playCard = useCallback((cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => {
        props.room.send('playCard', {
            cardId,
            cardType,
            targetType,
            targetId,
        });
    }, [props.room]);

    const selectTarget = useCallback((targetId: string) => {
        props.room.send('selectTarget', { targetId });
    }, [props.room]);

    const ejectWeapon = useCallback((slotId: string) => {
        props.room.send('ejectWeapon', { slotId });
    }, [props.room]);

    if (!localShip?.tacticalState?.hand) {
        return <div>unable to load</div>;
    }

    const tacticalState = localShip.tacticalState as unknown as Snapshot<TacticalSystemInfo>;

    if (isOutsideEncounter(phase, encounterKind)) {
        return (
            <NonEncounterDisplay
                crew="tactical"
                shop={shop}
                orders={orders}
                rewards={rewards}
                salvage={salvage}
                onPause={pause}
                deckSize={tacticalState.deck.length}
                deckView={deckView}
                cardGeneration={tacticalState.cardGeneration}
            >
                {(phase === 'sectorIntro' || phase === 'sectorOutro') && !isChangingScene && (
                    <SectorMessagePrompt message={message} onDismiss={dismissMessage} />
                )}
            </NonEncounterDisplay>
        );
    }

    const viewerFaction = localShip?.faction ?? null;
    const viewer: RelationshipViewer = {
        shipId: props.shipId,
        faction: viewerFaction,
        relations: viewerFaction ? factions?.[viewerFaction]?.relations ?? null : null,
    };

    return (
        <>
            {prompt && <CommsPrompt prompt={prompt} onAnswer={answerPrompt} />}
            <TacticalDisplay
                cards={tacticalState.hand}
                slots={tacticalState.slots}
                shipMotion={localShip.motion}
                targets={targets}
                subTargetsByTarget={tacticalState.subTargetsByTarget}
                scannedHull={localShip.scannedHull ?? null}
                onPause={pause}
                power={tacticalState.powerLevel}
                deckSize={tacticalState.deck.length}
                deckView={deckView}
                playCard={playCard}
                ejectWeapon={ejectWeapon}
                cardGeneration={tacticalState.cardGeneration}
                viewer={viewer}
                contactLabels={localShip.contactLabels as Partial<Record<string, string>> | undefined}
                onTargetSelected={selectTarget}
                lockTargetId={tacticalState.lockTargetId}
                lockLevel={tacticalState.lockLevel}
                holdingFire={tacticalState.holdingFire}
                aimSteadied={tacticalState.aimSteadied}
                helmAccuracy={tacticalState.helmAccuracy}
                helmEvasionIgnoredId={tacticalState.helmEvasionIgnoredId}
                helmAttackRunPower={tacticalState.helmAttackRunPower}
                helmWorkedSideTargetId={tacticalState.helmWorkedSideTargetId}
                helmWorkedSide={tacticalState.helmWorkedSide}
                helmWorkedSideAccuracy={tacticalState.helmWorkedSideAccuracy}
                shotResults={shotResults}
            />
        </>
    );
};
