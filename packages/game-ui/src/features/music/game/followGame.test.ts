import { describe, expect, it } from 'vitest';
import { followGame, musicCue, type FollowingMusic, type MusicGameState } from './followGame';

/** Records what the music is told, in order. */
function recorder() {
    const calls: unknown[][] = [];
    const music: FollowingMusic = {
        setCue: cue => calls.push(['setCue', cue]),
        cut: () => calls.push(['cut']),
        end: outcome => calls.push(['end', outcome]),
        setPaused: paused => calls.push(['setPaused', paused]),
        restartEncounter: () => calls.push(['restartEncounter']),
    };
    return { music, calls };
}

const disconnected: MusicGameState = { connected: false, reconnecting: false, gameStatus: null, phase: null, outcome: null, encounterId: null, encounterKind: null, encounterOutcome: null };
const lobby: MusicGameState = { ...disconnected, connected: true, gameStatus: 'setup' };
const map: MusicGameState = { ...lobby, gameStatus: 'active', phase: 'map' };
const encounter: MusicGameState = { ...map, phase: 'encounter', encounterId: 'slowBoat', encounterKind: 'combat' };

/** Follow the game through some states, returning what the music was told at each. */
function follow(...states: MusicGameState[]) {
    const { music, calls } = recorder();
    let previous: MusicGameState | null = null;
    return states.map((state) => {
        calls.length = 0;
        previous = followGame(music, previous, state);
        return [...calls];
    });
}

describe('musicCue', () => {
    it('plays the menu\'s song until the game starts, also in the lobby', () => {
        expect(musicCue(disconnected)).toEqual({ kind: 'menu' });
        expect(musicCue(lobby)).toEqual({ kind: 'menu' });
    });

    it('plays an encounter\'s song during it, and silence elsewhere', () => {
        expect(musicCue(map)).toEqual({ kind: 'silence' });
        expect(musicCue({ ...map, phase: 'sectorIntro' })).toEqual({ kind: 'silence' });
        expect(musicCue(encounter)).toEqual({ kind: 'encounter', encounterId: 'slowBoat' });
    });

    it('plays the station song at a station', () => {
        expect(musicCue({ ...encounter, encounterKind: 'repair' })).toEqual({ kind: 'station' });
        expect(musicCue({ ...encounter, encounterKind: 'armsDealer' })).toEqual({ kind: 'station' });
    });

    it('is silent once the ship is destroyed', () => {
        expect(musicCue({ ...encounter, gameStatus: 'ended', outcome: 'defeat' })).toEqual({ kind: 'silence' });
    });
});

describe('followGame', () => {
    it('sets the cue and whether it\'s paused the first time', () => {
        expect(follow(disconnected)[0]).toEqual([['setCue', { kind: 'menu' }], ['setPaused', false]]);
    });

    it('passes on only what changed', () => {
        const [, same, paused] = follow(encounter, { ...encounter }, { ...encounter, gameStatus: 'paused' });
        expect(same).toEqual([]);
        expect(paused).toEqual([['setPaused', true]]);
    });

    it('plays the lobby\'s outro when the game starts, before moving on to the next cue', () => {
        const [, started] = follow(lobby, { ...lobby, gameStatus: 'active', phase: 'sectorIntro' });
        expect(started).toEqual([['end', 'success'], ['setCue', { kind: 'silence' }], ['setPaused', false]]);
    });

    it('keeps the lobby\'s song going from the main menu, without starting it again', () => {
        const [, joined] = follow(disconnected, lobby);
        expect(joined).toEqual([['setPaused', false]]);
    });

    it('cuts the music dead when the ship is destroyed, rather than fading to silence', () => {
        const [, destroyed] = follow(encounter, { ...encounter, gameStatus: 'ended', outcome: 'defeat' });
        expect(destroyed).toEqual([['cut'], ['setPaused', false]]);
    });

    it('keeps the encounter\'s music going when the game is won, for its outro', () => {
        const [, won] = follow(encounter, { ...encounter, gameStatus: 'ended', outcome: 'victory', encounterOutcome: 'success' });
        expect(won).toEqual([['setPaused', false], ['end', 'success']]);
    });

    it('ends the encounter once it\'s decided, after setting its cue', () => {
        const [, decided] = follow(encounter, { ...encounter, encounterOutcome: 'failure' });
        expect(decided).toEqual([['end', 'failure']]);

        const [joinedLate] = follow({ ...encounter, encounterOutcome: 'success' });
        expect(joinedLate).toEqual([['setCue', { kind: 'encounter', encounterId: 'slowBoat' }], ['setPaused', false], ['end', 'success']]);
    });

    it('ends a new encounter\'s music too, if the outcome carried over to it', () => {
        const ended = { ...encounter, encounterOutcome: 'success' } as const;
        const [, next] = follow(ended, { ...ended, encounterId: 'tollCollectors' });
        expect(next).toEqual([['setCue', { kind: 'encounter', encounterId: 'tollCollectors' }], ['end', 'success']]);
    });

    it('starts the encounter\'s music again when its outcome clears, e.g. dev tools loading it again', () => {
        const [, , restarted] = follow(encounter, { ...encounter, encounterOutcome: 'success' }, encounter);
        expect(restarted).toEqual([['restartEncounter']]);
    });

    describe('while the game is being rejoined', () => {
        const reconnecting: MusicGameState = { ...disconnected, reconnecting: true };
        const joinedWithoutState: MusicGameState = { ...disconnected, connected: true };

        it('carries on as it was, rather than going to the menu\'s song and back', () => {
            expect(follow(encounter, reconnecting, joinedWithoutState, encounter).slice(1)).toEqual([[], [], []]);
        });

        it('catches up with what happened meanwhile', () => {
            const [, , , rejoined] = follow(encounter, reconnecting, joinedWithoutState, { ...encounter, encounterOutcome: 'success' });
            expect(rejoined).toEqual([['end', 'success']]);
        });

        it('plays the menu\'s song if the player gives up', () => {
            const [, , quit] = follow(encounter, reconnecting, disconnected);
            expect(quit).toEqual([['setCue', { kind: 'menu' }], ['setPaused', false]]);
        });
    });
});
