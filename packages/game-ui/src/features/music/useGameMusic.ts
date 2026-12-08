import { useRoomState } from '@colyseus/react';
import { isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { GameMusic, type MusicCue } from 'common-ui/features/music/game/GameMusic';
import { MusicPlayer } from 'common-ui/features/music/MusicPlayer';
import { useMusicVolume } from 'common-ui/features/music/musicSettings';
import { useEffect, useMemo, useRef } from 'react';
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
 */
export function useGameMusic(room: Room<unknown, GameState> | null, shipId: string | null) {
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

    const destroyed = gameStatus === 'ended' && outcome === 'defeat';

    const cue = useMemo((): MusicCue => {
        if (!room || gameStatus === null || gameStatus === 'setup') {
            return { kind: 'menu' };
        }
        if (destroyed || phase !== 'encounter' || !encounterId) {
            return { kind: 'silence' };
        }
        return isStationKind(encounterKind) ? { kind: 'station' } : { kind: 'encounter', encounterId };
    }, [room, gameStatus, destroyed, phase, encounterId, encounterKind]);

    useEffect(() => {
        music.setVolume(volume);
    }, [music, volume]);

    // The lobby's music plays its outro when the countdown ends and the game starts, which it then finishes over the sector intro.
    const previousStatus = useRef(gameStatus);
    useEffect(() => {
        if (previousStatus.current === 'setup' && gameStatus === 'active') {
            music.end('success');
        }
        previousStatus.current = gameStatus;
    }, [music, gameStatus]);

    useEffect(() => {
        if (destroyed) {
            music.cut();
        } else {
            music.setCue(cue);
        }
    }, [music, cue, destroyed]);

    useEffect(() => {
        music.setPaused(gameStatus === 'paused');
    }, [music, gameStatus]);

    useEffect(() => {
        if (encounterOutcome) {
            music.end(encounterOutcome);
        }
    }, [music, encounterOutcome, cue]);

    // Dev tools can load another encounter straight after one has ended, even the same one: its music starts afresh.
    const previousOutcome = useRef(encounterOutcome);
    useEffect(() => {
        if (previousOutcome.current && !encounterOutcome) {
            music.restartEncounter();
        }
        previousOutcome.current = encounterOutcome;
    }, [music, encounterOutcome]);

    useEffect(() => {
        music.setProgress(progress);
    }, [music, progress]);

    useEffect(() => {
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
            room.onMessage<ShipHit>('shipHit', ({ system }) => music.hit(system)),
            room.onMessage<WeaponEffect>('weaponEffect', (effect) => {
                if (effect.type === 'shot') {
                    music.shotsFired();
                }
            }),
        ];
        return () => unsubscribers.forEach(unsubscribe => unsubscribe());
    }, [music, room]);
}
