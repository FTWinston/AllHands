import { useRoomState, type Snapshot } from '@colyseus/react';
import { isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { FieldInfo } from 'common-data/features/space/types/FieldInfo';
import { FactionRelationshipMap, GameObjectInfo, PlayerShipInfo, RelationshipViewer, ShipInfo } from 'common-data/features/space/types/GameObjectInfo';
import { Screen } from 'common-ui/components/Screen';
import { ScreenFade } from 'common-ui/components/ScreenFade';
import { sounds } from 'common-ui/features/sound/sounds';
import { useBridgeChatter } from 'common-ui/features/sound/useBridgeChatter';
import { useWakeLock } from 'common-ui/hooks/useWakeLock';
import { useWeaponEffects } from 'common-ui/hooks/useWeaponEffects';
import { FC, PropsWithChildren, useEffect, useRef } from 'react';
import { addKnownCardTypes } from '../cardCompendium/utils/knownCardStorage';
import { CommsDisplay } from './components/CommsDisplay';
import { LowHullWarning } from './components/LowHullWarning';
import { ObjectiveDisplay } from './components/ObjectiveDisplay';
import { OutfittingDisplay } from './components/OutfittingDisplay';
import { SalvageDisplay } from './components/SalvageDisplay';
import { StationDisplay } from './components/StationDisplay';
import { ViewscreenDisplay } from './components/ViewscreenDisplay';
import { ViewscreenPhaseDisplay } from './components/ViewscreenPhaseDisplay';
import { WeakPointWarning } from './components/WeakPointWarning';
import { useShowOutcome } from './hooks/useShowOutcome';
import { useViewscreenEffects } from './hooks/useViewscreenEffects';
import type { OutfitBundleInfo, RoleCardInfo, SalvageCardInfo } from 'common-data/features/cards/types/CardRewardInfo';
import type { GameOutcome, GamePhase } from 'common-data/features/sectors/types/GamePhase';
import type { HailInfo } from 'common-data/features/sectors/types/HailInfo';
import type { EncounterOutcome, ObjectiveInfo } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { SectorMapInfo } from 'common-data/features/sectors/types/SectorMapInfo';
import type { SectorMessageInfo } from 'common-data/features/sectors/types/SectorMessageInfo';
import type { SectorNodeKind } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { ClientRoom } from 'common-ui/types/ClientRoom';

type Props = PropsWithChildren<{
    room: ClientRoom;
    shipId: string;
    showMenu: () => void;
    /** Set while the pause menu hides this, so there's no use in drawing it. */
    covered: boolean;
    /** Omitted in a multi-crew game. */
    newGame?: () => void;
}>;

/** The main screen, fading out and back in around scene changes. */
export const Viewscreen: FC<Props> = (props) => {
    const sceneChange = useRoomState(props.room, state => state.sceneChange);

    useEffect(() => {
        if (sceneChange === 'travel') {
            sounds.warp();
        }
    }, [sceneChange]);

    return (
        <>
            <ViewscreenScene {...props} />
            <ScreenFade covered={!!sceneChange} fadeInOnMount />
        </>
    );
};

/** Whatever the current phase of the game calls for: the space view during a fight, the station while docked, otherwise the sector map, messages, etc. */
const ViewscreenScene: FC<Props> = (props) => {
    const objects = useRoomState(props.room, state => state.objects) as Record<string, GameObjectInfo>;
    const factions = useRoomState(props.room, state => state.factions) as Record<string, { relations: FactionRelationshipMap }>;
    const fields = useRoomState(props.room, state => state.fields) as Record<string, FieldInfo> | undefined;
    const localShip = objects[props.shipId];
    const weaponEffectsRef = useWeaponEffects(props.room);

    // Friend and foe stay the same while watching the ship explode, once it's gone.
    const viewerFaction = useRef(localShip?.faction ?? null);
    viewerFaction.current = localShip?.faction ?? viewerFaction.current;

    const phase = (useRoomState(props.room, state => state.phase) ?? null) as GamePhase | null;
    const gameStatus = useRoomState(props.room, state => state.gameStatus);
    const isEnded = gameStatus === 'ended';
    const outcome = (useRoomState(props.room, state => state.outcome) ?? null) as GameOutcome | null;
    const runDifficulty = useRoomState(props.room, state => state.runDifficulty);
    // Snapshots are plain objects, so the shared info interfaces describe them.
    const map = (useRoomState(props.room, state => state.map) ?? null) as unknown as SectorMapInfo | null;
    const message = (useRoomState(props.room, state => state.message) ?? null) as unknown as SectorMessageInfo | null;
    const objective = (useRoomState(props.room, state => state.objective) ?? null) as unknown as ObjectiveInfo | null;
    const encounterOutcome = (useRoomState(props.room, state => state.encounterOutcome) ?? null) as EncounterOutcome | null;
    const hail = (useRoomState(props.room, state => state.hail) ?? null) as unknown as HailInfo | null;

    useViewscreenEffects(props.room, props.shipId, phase, isEnded ? outcome : null);
    useBridgeChatter(gameStatus === 'active' && phase !== null);
    useWakeLock(!props.covered);
    const showOutcome = useShowOutcome(isEnded, outcome);

    const encounterKind = (useRoomState(props.room, state => state.encounterKind) ?? null) as SectorNodeKind | null;
    const encounterName = useRoomState(props.room, state => state.encounter?.name);

    const hull = (localShip as ShipInfo | undefined)?.hullState;
    const antimatter = (localShip as PlayerShipInfo | undefined)?.antimatter;

    // Whatever the crew sees this game becomes known on this device, for the card compendium.
    const seenCardTypes = (localShip as PlayerShipInfo | undefined)?.seenCardTypes;
    const prompt = (localShip as PlayerShipInfo | undefined)?.comms?.prompt ?? null;
    const salvage = ((localShip as PlayerShipInfo | undefined)?.salvage ?? []) as Snapshot<SalvageCardInfo[]>;
    const salvageChooser = ((localShip as PlayerShipInfo | undefined)?.salvageChooser ?? '') as CrewRoleName | '';
    const salvageHidden = (localShip as PlayerShipInfo | undefined)?.salvageHidden ?? false;
    const outfitBundles = ((localShip as PlayerShipInfo | undefined)?.outfitBundles ?? []) as Snapshot<OutfitBundleInfo[]>;
    // Snapshots of map schemas are plain objects.
    const bundleVotes = ((localShip as PlayerShipInfo | undefined)?.bundleVotes ?? {}) as Readonly<Partial<Record<CrewRoleName, number>>>;
    const outfitPicks = ((localShip as PlayerShipInfo | undefined)?.outfitPicks ?? []) as Snapshot<RoleCardInfo[]>;
    const outfitPickers = crewRoleNames.filter(role => outfitPicks.some(offer => offer.role === role));
    useEffect(() => {
        if (seenCardTypes) {
            addKnownCardTypes(seenCardTypes);
        }
    }, [seenCardTypes]);

    if (showOutcome || phase !== 'encounter') {
        return (
            <ViewscreenPhaseDisplay
                phase={phase}
                isEnded={isEnded}
                outcome={outcome}
                runDifficulty={runDifficulty}
                map={map}
                message={message}
                antimatter={antimatter}
                showMenu={props.showMenu}
                newGame={props.newGame}
            >
                {props.children}
                {/* Over the sector map, unless the chooser is holding it out of the way. */}
                {phase === 'map' && !isEnded && !showOutcome && salvageChooser && salvage.length > 0 && !salvageHidden && (
                    <SalvageDisplay cards={salvage} chooser={salvageChooser} />
                )}
            </ViewscreenPhaseDisplay>
        );
    }

    if (isStationKind(encounterKind)) {
        return (
            <Screen>
                <StationDisplay
                    kind={encounterKind}
                    name={encounterName ?? ''}
                    antimatter={antimatter}
                    showMenu={props.showMenu}
                    body={encounterKind === 'outfitting' ? <OutfittingDisplay bundles={outfitBundles} votes={bundleVotes} pickers={outfitPickers} /> : undefined}
                >
                    {props.children}
                </StationDisplay>
            </Screen>
        );
    }

    const faction = viewerFaction.current;
    const viewer: RelationshipViewer = {
        shipId: props.shipId,
        faction,
        relations: faction ? factions?.[faction]?.relations ?? null : null,
    };

    return (
        <ViewscreenDisplay
            center={localShip ? localShip.motion : null}
            objects={objects}
            fields={fields}
            viewer={viewer}
            contactLabels={(localShip as PlayerShipInfo | undefined)?.contactLabels as Partial<Record<string, string>> | undefined}
            tacticalTargetId={(localShip as PlayerShipInfo | undefined)?.tacticalTargetId}
            scienceTargetId={(localShip as PlayerShipInfo | undefined)?.scienceTargetId}
            weaponEffectsRef={weaponEffectsRef}
            showMenu={props.showMenu}
            covered={props.covered}
        >
            {props.children}
            {objective && <ObjectiveDisplay objective={objective} outcome={encounterOutcome} />}
            <CommsDisplay hail={hail} prompt={prompt} />
            {hull && <LowHullWarning health={hull.health} maxHealth={hull.maxHealth} />}
            <WeakPointWarning systems={(localShip as PlayerShipInfo | undefined)?.systemSummaries} />
        </ViewscreenDisplay>
    );
};
