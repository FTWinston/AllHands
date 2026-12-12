import { isStationKind } from 'common-data/features/sectors/utils/isStationKind';
import { sameCue, type GameMusic, type MusicCue } from './GameMusic';
import type { GameOutcome, GamePhase } from 'common-data/features/sectors/types/GamePhase';
import type { EncounterOutcome } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { SectorNodeKind } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { GameStatus } from 'engine/types/GameStatus';

/** What the music follows of the game's synced state. */
export interface MusicGameState {
    /** False while not connected to a game. */
    readonly connected: boolean;
    readonly gameStatus: GameStatus | null;
    readonly phase: GamePhase | null;
    readonly outcome: GameOutcome | null;
    readonly encounterId: string | null;
    readonly encounterKind: SectorNodeKind | null;
    readonly encounterOutcome: EncounterOutcome | null;
}

/** The game is over because the crew's ship was destroyed. */
export function shipDestroyed(state: MusicGameState) {
    return state.gameStatus === 'ended' && state.outcome === 'defeat';
}

/** What should be playing: the menu's song until the game starts (also in the lobby), then each encounter's or station's song, and silence elsewhere. */
export function musicCue(state: MusicGameState): MusicCue {
    if (!state.connected || state.gameStatus === null || state.gameStatus === 'setup') {
        return { kind: 'menu' };
    }
    if (shipDestroyed(state) || state.phase !== 'encounter' || !state.encounterId) {
        return { kind: 'silence' };
    }
    return isStationKind(state.encounterKind) ? { kind: 'station' } : { kind: 'encounter', encounterId: state.encounterId };
}

/** What `followGame` tells the music. */
export type FollowingMusic = Pick<GameMusic, 'setCue' | 'cut' | 'end' | 'setPaused' | 'restartEncounter'>;

/**
 * Tell the music what's changed in the game, from one snapshot of its state to the next (or from nothing, the first time).
 * Only what changed is passed on, in this order, as each step can depend on the one before.
 */
export function followGame(music: FollowingMusic, previous: MusicGameState | null, next: MusicGameState) {
    // The lobby's music plays its outro when the countdown ends and the game starts, which it then finishes over the sector intro.
    if (previous?.gameStatus === 'setup' && next.gameStatus === 'active') {
        music.end('success');
    }

    // The ship being destroyed cuts the music dead, on the explosion.
    const cue = musicCue(next);
    const destroyed = shipDestroyed(next);
    const cueChanged = !previous || destroyed !== shipDestroyed(previous) || !sameCue(cue, musicCue(previous));
    if (cueChanged) {
        if (destroyed) {
            music.cut();
        } else {
            music.setCue(cue);
        }
    }

    if (!previous || previous.gameStatus !== next.gameStatus) {
        music.setPaused(next.gameStatus === 'paused');
    }

    if (next.encounterOutcome && (cueChanged || previous?.encounterOutcome !== next.encounterOutcome)) {
        music.end(next.encounterOutcome);
    }

    // Dev tools can load another encounter straight after one has ended, even the same one: its music starts afresh.
    if (previous?.encounterOutcome && !next.encounterOutcome) {
        music.restartEncounter();
    }
}
