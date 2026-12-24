import { useRoomState } from '@colyseus/react';
import { useEffect, useMemo, useRef } from 'react';
import { followGame, isOutOfTouch, type MusicGameState } from './game/followGame';
import { GameMusic, hitStrength } from './game/GameMusic';
import { MusicPlayer } from './MusicPlayer';
import { useMusicVolume } from './musicSettings';
import type { Room } from '@colyseus/sdk';
import type { GameOutcome, GamePhase } from 'common-data/features/sectors/types/GamePhase';
import type { EncounterOutcome } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { SectorNodeKind } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { CardPlayed } from 'common-data/features/ships/types/CardPlayed';
import type { ShipHit } from 'common-data/features/ships/types/ShipHit';
import type { PlayerShipInfo, SystemSummariesInfo } from 'common-data/features/space/types/GameObjectInfo';
import type { WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import type { GameState } from 'engine/state/GameState';
import type { GameStatus } from 'engine/types/GameStatus';

// Stands in for the room before there is one, so useRoomState can still be called.
const emptyRoom = { state: null, serializer: { decoder: null } } as unknown as Room<unknown, GameState>;

/** The one music director for the whole app: the music carries on across screens, e.g. through the pause menu. */
let gameMusic: GameMusic | null = null;

function getGameMusic() {
    if (!gameMusic) {
        let player: MusicPlayer | null = null;
        gameMusic = new GameMusic(() => (player = MusicPlayer.create()));

        // Dev tools: the music can be inspected from the console, e.g. how well its clock keeps ahead (`allHandsMusic.player.timing`).
        if (import.meta.env.DEV_TOOLS) {
            const music = gameMusic;
            Object.assign(window, { allHandsMusic: { music, get player() {
                return player;
            } } });
        }
    }
    return gameMusic;
}

/**
 * Play the game's music on the viewscreen: the main menu's song (also in the lobby), each encounter's song, following the ship,
 * the stations' song, and silence everywhere else. It's used above every screen, so it keeps playing through the pause menu.
 * @param room null while not connected to a game.
 * @param reconnecting whether the connection to a game was lost, and it's being rejoined.
 */
export function useGameMusic(room: Room<unknown, GameState> | null, shipId: string | null, reconnecting: boolean) {
    const music = getGameMusic();
    const volume = useMusicVolume();
    const roomOrEmpty = room ?? emptyRoom;

    const gameStatus = (useRoomState(roomOrEmpty, state => state.gameStatus) ?? null) as GameStatus | null;
    const phase = (useRoomState(roomOrEmpty, state => state.phase) ?? null) as GamePhase | null;
    const outcome = (useRoomState(roomOrEmpty, state => state.outcome) ?? null) as GameOutcome | null;
    const encounterId = useRoomState(roomOrEmpty, state => state.encounterId) ?? null;
    const encounterKind = (useRoomState(roomOrEmpty, state => state.encounterKind) ?? null) as SectorNodeKind | null;
    const encounterOutcome = (useRoomState(roomOrEmpty, state => state.encounterOutcome) ?? null) as EncounterOutcome | null;
    const progress = useRoomState(roomOrEmpty, state => state.musicProgress) ?? 0;
    // Snapshots are plain objects, so the shared info interfaces describe them.
    const systems = useRoomState(roomOrEmpty, state => (shipId ? (state.objects as unknown as Record<string, PlayerShipInfo | undefined> | undefined)?.[shipId]?.systemSummaries : undefined)) as SystemSummariesInfo | undefined;

    const state = useMemo((): MusicGameState => ({ connected: room !== null, reconnecting, gameStatus, phase, outcome, encounterId, encounterKind, encounterOutcome }),
        [room, reconnecting, gameStatus, phase, outcome, encounterId, encounterKind, encounterOutcome]);

    useEffect(() => {
        music.setVolume(volume);
    }, [music, volume]);

    // Passes on what changed since the last time, in order: see followGame.
    const previousState = useRef<MusicGameState | null>(null);
    useEffect(() => {
        previousState.current = followGame(music, previousState.current, state);
    }, [music, state]);

    const outOfTouch = isOutOfTouch(state);
    useEffect(() => {
        if (!outOfTouch) {
            music.setProgress(progress);
        }
    }, [music, progress, outOfTouch]);

    // The latest systems, for how hard each hit is.
    const latestSystems = useRef(systems);
    useEffect(() => {
        latestSystems.current = systems;
        if (systems) {
            music.setSystems(Object.fromEntries(Object.entries(systems).map(([id, system]) => [id, {
                power: system.powerLevel,
                damage: system.maxHealth > 0 ? 1 - system.health / system.maxHealth : 0,
            }])));
        }
    }, [music, systems]);

    useEffect(() => {
        if (!room) {
            return;
        }

        const unsubscribers = [
            room.onMessage<CardPlayed>('cardPlayed', ({ system }) => music.cardPlayed(system)),
            room.onMessage<ShipHit>('shipHit', ({ system, damage }) => music.hit(system, hitStrength(damage, latestSystems.current?.[system]?.maxHealth ?? 0))),
            room.onMessage<WeaponEffect>('weaponEffect', (effect) => {
                if (effect.type === 'shot') {
                    music.shotsFired();
                }
            }),
        ];
        return () => unsubscribers.forEach(unsubscribe => unsubscribe());
    }, [music, room]);
}
