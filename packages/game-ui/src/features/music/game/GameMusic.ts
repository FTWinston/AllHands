import { Conductor, type EncounterOutcome } from '../Conductor';
import { getBand, getEncounterSongId, getGameBandId, getMusicChoices, getSong } from '../musicRegistry';
import { musicVolumeGain } from '../musicSettings';
import { layerIds, type LayerId } from '../types/Score';
import { validateScore } from '../utils/validateScore';
import { menuEventsBetween } from './menuScript';
import type { MusicPlayer } from '../MusicPlayer';
import type { Score } from '../types/ValidScore';

/*
 * What the game's music plays, and when: the main menu's song, each encounter's, the stations', or silence.
 * The game tells it what's happening (see `followGame`), and it drives a conductor and the player from that.
 */

/** What should be playing. */
export type MusicCue
    = | { readonly kind: 'silence' }
    /** The main menu and the lobby. */
        | { readonly kind: 'menu' }
        | { readonly kind: 'encounter'; readonly encounterId: string }
        | { readonly kind: 'station' };

/** A system's power (0 to 5) and damage (0 to 1), for its layer. */
export interface SystemLevel {
    readonly power: number;
    readonly damage: number;
}

/** How long the music takes to fade away when there's nothing to play, e.g. over the jump when warping away. */
const fadeOutSeconds = 1.2;
/** Cut off hard, but not so hard that it clicks. */
const cutSeconds = 0.02;

/** A hit that takes this share of its system's health, or more, makes its layer stumble as hard as it can. */
const fullHitShare = 0.25;

/** A station plays only these layers, at these powers, whatever the ship's systems are doing. */
const stationPowers: Readonly<Record<LayerId, number>> = { reactor: 2, helm: 0, tactical: 0, science: 1, engineer: 0, hull: 1 };

/**
 * Which of a song's stages encounter progress (0 to 1) picks: the stages split it evenly, and the last one runs to the end.
 * The server only knows the progress, as songs are only in the clients.
 */
export function progressToStage(progress: number, stageCount: number) {
    return Math.max(0, Math.min(stageCount - 1, Math.floor(progress * stageCount)));
}

/**
 * How hard a hit makes its layer stumble, from 0 to 1: the share of its system's health that it took, up to a quarter.
 * A hit that the shields absorbed entirely takes none, so it doesn't stumble at all.
 */
export function hitStrength(damage: number, maxHealth: number) {
    if (!(damage > 0)) {
        return 0;
    }
    return Math.min(1, damage / Math.max(1, maxHealth) / fullHitShare);
}

/** The score for a song, played by the game's band; null if either is missing or doesn't validate. */
export function gameScore(songId: string | null | undefined): Score | null {
    const bandId = getGameBandId();
    const band = bandId ? getBand(bandId) : null;
    const song = songId ? getSong(songId) : null;
    if (!band || !song) {
        return null;
    }

    const result = validateScore(band, song);
    if (!result.score) {
        console.warn(`Music: ${songId} doesn't validate`, result.errors);
    }
    return result.score;
}

/** What the game's music needs of a player, so it can be tested without audio. */
export type GameMusicPlayer = Pick<MusicPlayer, 'start' | 'stop' | 'fadeOut' | 'releaseRecordings' | 'playing' | 'conductor'> & {
    volume: number;
    onFinished: (() => void) | null;
};

export class GameMusic {
    private player: GameMusicPlayer | null = null;
    private currentCue: MusicCue = { kind: 'silence' };
    private volumeStep = 0;
    private paused = false;
    private progress = 0;
    /** How the current cue's encounter (or the wait in the lobby) ended, if it has: its music, started again, plays the outro. */
    private outcome: EncounterOutcome | null = null;
    private readonly systems = new Map<LayerId, SystemLevel>();
    private menuTimer: ReturnType<typeof setInterval> | null = null;
    private menuElapsed = 0;

    /** @param createPlayer Makes the player the first time there's something to play, which may be null where there's no Web Audio. */
    constructor(private readonly createPlayer: () => GameMusicPlayer | null) {}

    get cue() {
        return this.currentCue;
    }

    /** The conductor that's playing, if any. */
    get conductor() {
        return this.player?.playing ? this.player.conductor : null;
    }

    /**
     * The Music setting: 0 is off, up to 4. Turning it off cuts the music off, and lets go of any recorded instruments, so they can be freed
     * (music merely stopping, e.g. on the map, keeps them). Turning it on starts the current cue's music afresh, or its outro if it's over.
     */
    setVolume(step: number) {
        const wasOff = this.volumeStep === 0;
        this.volumeStep = step;

        if (step === 0) {
            this.stopMenuScript();
            this.player?.stop();
            this.player?.releaseRecordings();
        } else if (wasOff) {
            this.startCue();
        } else if (this.player) {
            this.player.volume = musicVolumeGain(step);
        }
    }

    /**
     * Change what should be playing. The same cue again changes nothing; a new one starts its music from the beginning.
     * Silence fades out what's playing, unless it's already playing its outro, which it then finishes.
     */
    setCue(cue: MusicCue) {
        if (sameCue(cue, this.currentCue)) {
            return;
        }
        this.currentCue = cue;
        this.outcome = null;
        this.startCue();
    }

    /** Pausing fades out over a beat and holds; resuming starts again from the next bar. The build-up is frozen meanwhile. */
    setPaused(paused: boolean) {
        this.paused = paused;
        this.conductor?.setPaused(paused);
    }

    /** The ship's systems' power and damage. Only an encounter's music follows them. */
    setSystems(systems: Readonly<Partial<Record<LayerId, SystemLevel>>>) {
        for (const id of layerIds) {
            const system = systems[id];
            if (system) {
                this.systems.set(id, system);
            }
        }
        if (this.currentCue.kind === 'encounter') {
            this.applySystems();
        }
    }

    /** The encounter's progress, from 0 to 1, which picks its song's stage. */
    setProgress(progress: number) {
        this.progress = progress;
        if (this.currentCue.kind === 'encounter') {
            this.applyProgress();
        }
    }

    /** A crew system played a card: its layer gets a flourish and a boost. */
    cardPlayed(layer: LayerId) {
        if (this.currentCue.kind === 'encounter') {
            this.conductor?.playCard(layer);
        }
    }

    /** A crew system was hit: its layer stumbles, as hard as the hit's strength (see `hitStrength`). A hit with no strength does nothing. */
    hit(layer: LayerId, strength: number) {
        if (this.currentCue.kind === 'encounter' && strength > 0) {
            this.conductor?.hit(layer, strength);
        }
    }

    shotsFired() {
        if (this.currentCue.kind === 'encounter') {
            this.conductor?.shotsFired();
        }
    }

    /**
     * The encounter (or the wait in the lobby) is over: play the outro, then fade. A failure plays it held back, so it sounds deflated.
     * A station's music ignores this, as a station's objective is met on arrival: it plays until the ship leaves.
     */
    end(outcome: EncounterOutcome) {
        if (this.currentCue.kind === 'encounter' || this.currentCue.kind === 'menu') {
            this.outcome = outcome;
            this.stopMenuScript();
            this.conductor?.end(outcome);
        }
    }

    /** A new encounter has started that has the same cue as the one before, which had ended: start its music again, unless it's already started. */
    restartEncounter() {
        if (this.currentCue.kind === 'encounter' && (!this.player?.playing || this.player.conductor?.ending)) {
            this.outcome = null;
            this.startCue();
        }
    }

    /** The ship was destroyed: stop dead, on the explosion. */
    cut() {
        this.stopMenuScript();
        this.currentCue = { kind: 'silence' };
        this.player?.fadeOut(cutSeconds);
    }

    dispose() {
        this.stopMenuScript();
        this.player?.stop();
    }

    private startCue() {
        this.stopMenuScript();
        const cue = this.currentCue;

        if (cue.kind === 'silence') {
            if (this.player?.playing && !this.player.conductor?.ending) {
                this.player.fadeOut(fadeOutSeconds);
            }
            return;
        }

        if (this.volumeStep === 0) {
            return;
        }

        const choices = getMusicChoices();
        const songId = cue.kind === 'menu' ? choices.menu : cue.kind === 'station' ? choices.station : getEncounterSongId(cue.encounterId);
        const score = gameScore(songId);
        this.player ??= this.createPlayer();
        if (!score || !this.player) {
            this.player?.fadeOut(fadeOutSeconds);
            return;
        }

        const conductor = new Conductor(score);
        conductor.setPaused(this.paused);
        this.player.volume = musicVolumeGain(this.volumeStep);
        this.player.start(conductor);

        if (cue.kind === 'encounter') {
            this.applySystems();
            this.applyProgress();
        } else if (cue.kind === 'station') {
            for (const id of layerIds) {
                conductor.setPower(id, stationPowers[id]);
                conductor.setDamage(id, 0);
            }
        } else if (!this.outcome) {
            this.startMenuScript(conductor);
        }

        // Started again after it was over, e.g. the music turned back on: just the outro.
        if (this.outcome) {
            conductor.end(this.outcome);
        }
    }

    private applySystems() {
        const conductor = this.conductor;
        if (!conductor) {
            return;
        }
        for (const [id, system] of this.systems) {
            conductor.setPower(id, system.power);
            conductor.setDamage(id, system.damage);
        }
    }

    private applyProgress() {
        const conductor = this.conductor;
        conductor?.setStage(progressToStage(this.progress, conductor.score.stages.length));
    }

    /** The menu's music follows a script rather than a ship, a second at a time. */
    private startMenuScript(conductor: Conductor) {
        this.menuElapsed = -1;
        const advance = () => {
            const from = this.menuElapsed;
            this.menuElapsed++;
            for (const event of menuEventsBetween(from, this.menuElapsed)) {
                for (const [id, power] of Object.entries(event.power ?? {})) {
                    conductor.setPower(id as LayerId, power);
                }
                if (event.stage !== undefined) {
                    conductor.setStage(event.stage);
                }
                for (const id of event.cards ?? []) {
                    conductor.playCard(id);
                }
            }
        };
        for (const id of layerIds) {
            conductor.setDamage(id, 0);
        }
        advance();
        this.menuTimer = setInterval(advance, 1000);
    }

    private stopMenuScript() {
        if (this.menuTimer !== null) {
            clearInterval(this.menuTimer);
            this.menuTimer = null;
        }
    }
}

/** Whether two cues play the same music. */
export function sameCue(a: MusicCue, b: MusicCue) {
    return a.kind === b.kind && (a.kind !== 'encounter' || a.encounterId === (b as typeof a).encounterId);
}
