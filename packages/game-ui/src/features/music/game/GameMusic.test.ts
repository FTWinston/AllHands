import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEncounterSongId, getMusicChoices, getPoolSongs, getSong } from '../musicRegistry';
import { registerGameMusic } from '../scores/music';
import { GameMusic, hitStrength, progressToStage, type GameMusicPlayer } from './GameMusic';
import type { Conductor } from '../Conductor';

registerGameMusic();

class FakePlayer implements GameMusicPlayer {
    conductor: Conductor | null = null;
    volume = 0;
    onFinished: (() => void) | null = null;
    fadedOutOver: number | null = null;
    starts = 0;
    releases = 0;

    get playing() {
        return this.conductor !== null;
    }

    start(conductor: Conductor) {
        this.conductor = conductor;
        this.fadedOutOver = null;
        this.starts++;
    }

    stop() {
        this.conductor = null;
    }

    releaseRecordings() {
        this.releases++;
    }

    fadeOut(seconds: number) {
        if (this.conductor) {
            this.fadedOutOver = seconds;
            this.stop();
        }
    }
}

/** Play a conductor on for some bars, returning the last step. */
function playBars(conductor: Conductor, bars: number) {
    let step = conductor.step();
    for (let i = 1; i < bars * 16; i++) {
        step = conductor.step();
    }
    return step;
}

describe('progressToStage', () => {
    it('splits progress evenly between the stages', () => {
        expect(progressToStage(0, 5)).toBe(0);
        expect(progressToStage(0.19, 5)).toBe(0);
        expect(progressToStage(0.2, 5)).toBe(1);
        expect(progressToStage(0.5, 5)).toBe(2);
        expect(progressToStage(0.79, 5)).toBe(3);
        expect(progressToStage(0.8, 5)).toBe(4);
    });

    it('keeps the last stage to the end', () => {
        expect(progressToStage(1, 5)).toBe(4);
        expect(progressToStage(1, 3)).toBe(2);
    });

    it('stays in range', () => {
        expect(progressToStage(-0.5, 4)).toBe(0);
        expect(progressToStage(1.5, 4)).toBe(3);
        expect(progressToStage(0.7, 1)).toBe(0);
    });
});

describe('hitStrength', () => {
    it('is the share of its system\'s health that a hit took, full at a quarter', () => {
        expect(hitStrength(1, 20)).toBeCloseTo(0.2);
        expect(hitStrength(2, 20)).toBeCloseTo(0.4);
        expect(hitStrength(5, 20)).toBe(1);
        expect(hitStrength(12, 20)).toBe(1);
    });

    it('is nothing for a hit the shields absorbed', () => {
        expect(hitStrength(0, 20)).toBe(0);
    });

    it('copes with a system that has no health', () => {
        expect(hitStrength(1, 0)).toBe(1);
    });
});

describe('Encounter songs', () => {
    it('plays the song an encounter names', () => {
        expect(getEncounterSongId('slowBoat')).toBe('convoyEscort');
    });

    it('gives an encounter that names none a pool song, always the same one', () => {
        const songId = getEncounterSongId('noSuchEncounter');
        expect(getPoolSongs().map(([id]) => id)).toContain(songId);
        expect(getEncounterSongId('noSuchEncounter')).toBe(songId);
    });

    it('keeps the station song out of the pool', () => {
        expect(getPoolSongs().map(([id]) => id)).not.toContain(getMusicChoices().station);
    });
});

describe('GameMusic', () => {
    let player: FakePlayer;
    let music: GameMusic;

    beforeEach(() => {
        vi.useFakeTimers();
        player = new FakePlayer();
        music = new GameMusic(() => player);
        music.setVolume(2);
    });

    afterEach(() => {
        music.dispose();
        vi.useRealTimers();
    });

    it('plays nothing until there is something to play', () => {
        expect(player.playing).toBe(false);
        music.setCue({ kind: 'silence' });
        expect(player.playing).toBe(false);
    });

    it('plays an encounter\'s song, following the ship\'s systems', () => {
        music.setSystems({ tactical: { power: 5, damage: 0.7 } });
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });

        expect(player.conductor?.score.songName).toBe(getSong('convoyEscort')!.name);
        const step = playBars(player.conductor!, 1);
        const tactical = step.layers.find(layer => layer.id === 'tactical')!;
        expect(tactical.damage).toBe(70);
    });

    it('turns progress into the song\'s stage, at the next bar', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        const stages = player.conductor!.score.stages.length;

        music.setProgress(0.5);
        expect(playBars(player.conductor!, 1).stage).toBe(progressToStage(0.5, stages));
        music.setProgress(1);
        expect(playBars(player.conductor!, 1).stage).toBe(stages - 1);
    });

    it('starts afresh for each encounter, and keeps playing for the same one', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        expect(player.starts).toBe(1);

        music.setCue({ kind: 'encounter', encounterId: 'tollCollectors' });
        expect(player.starts).toBe(2);
    });

    it('starts the same encounter again once it has ended, but not while it is playing', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        music.restartEncounter();
        expect(player.starts).toBe(1);

        music.end('success');
        music.restartEncounter();
        expect(player.starts).toBe(2);
        expect(player.conductor!.ending).toBe(false);
    });

    it('fades out for silence, e.g. on warping away, keeping its recordings for the next encounter', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        music.setCue({ kind: 'silence' });
        expect(player.playing).toBe(false);
        expect(player.fadedOutOver).toBeGreaterThan(0.5);
        expect(player.releases).toBe(0);
    });

    it('plays the outro once the encounter is decided, and finishes it even if the crew leaves', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        playBars(player.conductor!, 2);
        music.end('success');
        expect(player.conductor!.ending).toBe(true);

        music.setCue({ kind: 'silence' });
        expect(player.playing).toBe(true);
        expect(playBars(player.conductor!, 1).inOutro).toBe(true);
    });

    it('holds every layer back for a failed objective', () => {
        music.setSystems({ helm: { power: 5, damage: 0 }, tactical: { power: 5, damage: 0 } });
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        playBars(player.conductor!, 1);
        music.end('failure');

        const step = playBars(player.conductor!, 1);
        expect(step.inOutro).toBe(true);
        const background = player.conductor!.score.buildUp.background;
        expect(Math.max(...step.layers.map(layer => layer.level))).toBeLessThanOrEqual(background);
    });

    it('cuts off dead when the ship is destroyed', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        music.cut();
        expect(player.playing).toBe(false);
        expect(player.fadedOutOver).toBeLessThan(0.1);
        expect(music.cue.kind).toBe('silence');
    });

    it('pauses and resumes the conductor, and starts new music paused while the game is', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        music.setPaused(true);
        playBars(player.conductor!, 1);
        expect(player.conductor!.step().held).toBe(true);

        music.setCue({ kind: 'station' });
        playBars(player.conductor!, 1);
        expect(player.conductor!.step().held).toBe(true);

        music.setPaused(false);
        expect(player.conductor!.step().held).toBe(false);
    });

    it('plays the station song with only its own layers, ignoring the ship and its outcome', () => {
        music.setSystems({ helm: { power: 5, damage: 0.9 } });
        music.setCue({ kind: 'station' });
        expect(player.conductor?.score.songName).toBe(getSong(getMusicChoices().station!)!.name);

        music.setSystems({ tactical: { power: 5, damage: 0.9 } });
        music.cardPlayed('helm');
        music.end('success');

        const step = playBars(player.conductor!, 8);
        expect(player.conductor!.ending).toBe(false);
        const playing = step.layers.filter(layer => layer.level > 0).map(layer => layer.id);
        expect(playing.sort()).toEqual(['hull', 'reactor', 'science']);
        expect(step.layers.every(layer => layer.damage === 0)).toBe(true);
    });

    it('ramps the menu music up over time, and plays its outro when the game starts', () => {
        music.setCue({ kind: 'menu' });
        expect(player.conductor?.score.songName).toBe(getSong(getMusicChoices().menu!)!.name);

        const early = playBars(player.conductor!, 1).stage;
        vi.advanceTimersByTime(130_000);
        const later = playBars(player.conductor!, 1);
        expect(later.stage).toBeGreaterThan(early);

        music.end('success');
        expect(player.conductor!.ending).toBe(true);
    });

    it('stops while the Music setting is off, and starts the current music afresh when it\'s turned back on', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        music.setVolume(0);
        expect(player.playing).toBe(false);
        expect(player.releases).toBe(1);

        music.setCue({ kind: 'station' });
        expect(player.playing).toBe(false);

        music.setVolume(3);
        expect(player.playing).toBe(true);
        expect(player.conductor?.score.songName).toBe(getSong(getMusicChoices().station!)!.name);
    });

    it('plays just the outro when the Music setting is turned back on after the encounter has ended, deflated after a failure', () => {
        music.setSystems({ helm: { power: 5, damage: 0 }, tactical: { power: 5, damage: 0 } });
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        music.end('failure');
        music.setVolume(0);
        music.setVolume(2);

        expect(player.conductor!.ending).toBe(true);
        const step = playBars(player.conductor!, 1);
        expect(step.inOutro).toBe(true);
        expect(Math.max(...step.layers.map(layer => layer.level))).toBeLessThanOrEqual(player.conductor!.score.buildUp.background);
    });

    it('forgets how an encounter ended once the music moves on, or the encounter starts again', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        music.end('success');
        music.restartEncounter();
        music.setVolume(0);
        music.setVolume(2);
        expect(player.conductor!.ending).toBe(false);

        music.end('success');
        music.setCue({ kind: 'silence' });
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        expect(player.conductor!.ending).toBe(false);
    });

    it('turns a hit into a stumble as strong as the hit, and ignores one that the shields absorbed', () => {
        music.setCue({ kind: 'encounter', encounterId: 'slowBoat' });
        const conductor = player.conductor!;
        const hit = vi.spyOn(conductor, 'hit');

        music.hit('helm', 0);
        expect(hit).not.toHaveBeenCalled();

        music.hit('helm', 0.5);
        expect(hit).toHaveBeenCalledWith('helm', 0.5);
    });
});
