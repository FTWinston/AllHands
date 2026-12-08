import { getAudioContext } from 'common-ui/features/sound/audio';
import { MusicMixer, type ChannelId } from './audio/MusicMixer';
import { NoteClock } from './audio/NoteClock';
import type { Conductor, ConductorStep } from './Conductor';
import type { Score } from './types/ValidScore';

/** Notes are queued this many seconds before they sound, so a short stall on the page doesn't make them late. */
const lookahead = 0.15;
/** A step queued less than this many seconds before it sounds was nearly late: the page stalled for most of the lookahead. */
const lateMargin = 0.02;

/** How well the clock has kept ahead of the music, to spot the page stalling. */
export interface PlayerTiming {
    /** Steps queued. */
    steps: number;
    /** Steps queued less than 20 ms before they sounded. */
    late: number;
    /** Times the page stalled for longer than the lookahead, so the music skipped ahead. */
    skips: number;
    /** The least time any step was queued ahead, in seconds. */
    minLead: number;
}

/**
 * Plays a conductor's music: a clock asks it for each step a little ahead of time, and the mixer schedules that step's notes.
 * It plays no impact or hit sounds of its own: the sound effects already do.
 */
export class MusicPlayer {
    readonly mixer: MusicMixer;
    private readonly clock: NoteClock;
    private currentConductor: Conductor | null = null;
    private nextStepTime = 0;
    /** Steps queued to play, oldest first, so the mixer's display can follow what's sounding. */
    private queue: { time: number; step: ConductorStep }[] = [];
    private sounding: ConductorStep | null = null;
    private stopTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly listeners = new Set<() => void>();

    /** How well the clock has kept ahead, since the player was made. Each late step is also logged. */
    readonly timing: PlayerTiming = { steps: 0, late: 0, skips: 0, minLead: Infinity };

    /** Called once the outro has finished, and the last notes have rung out. */
    onFinished: (() => void) | null = null;

    constructor(readonly context: BaseAudioContext, destination: AudioNode = context.destination, options: { volume?: number } = {}) {
        this.mixer = new MusicMixer(context, destination, options);
        this.clock = new NoteClock(() => this.tick());
    }

    /** A player on the audio context that the sound effects use, with its own output; null where there's no Web Audio. */
    static create(options: { volume?: number } = {}) {
        const context = getAudioContext();
        return context ? new MusicPlayer(context, context.destination, options) : null;
    }

    get conductor() {
        return this.currentConductor;
    }

    get playing() {
        return this.currentConductor !== null;
    }

    get usesWorkerClock() {
        return this.clock.usesWorker;
    }

    set volume(volume: number) {
        this.mixer.volume = volume;
    }

    setMuted(id: ChannelId, muted: boolean) {
        this.mixer.setMuted(id, muted);
    }

    setSolo(id: ChannelId, solo: boolean) {
        this.mixer.setSolo(id, solo);
    }

    meter(id: ChannelId) {
        return this.mixer.meter(id);
    }

    /** Start playing a conductor's music, from its current step. */
    start(conductor: Conductor) {
        this.cancelStop();
        if (this.context instanceof AudioContext && this.context.state !== 'running') {
            void this.context.resume();
        }

        this.currentConductor = conductor;
        this.mixer.applyScore(conductor.score);
        this.mixer.resetFade();
        this.queue = [];
        this.sounding = null;
        this.nextStepTime = this.context.currentTime + 0.08;
        this.clock.start();
        this.notify();
    }

    stop() {
        this.cancelStop();
        this.clock.stop();
        this.currentConductor = null;
        this.queue = [];
        this.sounding = null;
        this.mixer.resetFade();
        this.notify();
    }

    /** Stop asking for notes, and fade out whatever is still sounding over some seconds: a short time cuts it off. */
    fadeOut(seconds: number) {
        if (!this.currentConductor) {
            return;
        }
        this.stop();
        this.mixer.fadeOut(seconds);
    }

    /** Let go of the recorded instruments, so they can be freed, e.g. while the music is turned off. Starting a score loads them again. */
    releaseRecordings() {
        this.mixer.releaseInstruments();
    }

    dispose() {
        this.stop();
        this.clock.dispose();
        this.mixer.output.disconnect();
    }

    /** Swap a changed score in straight away: for hot reloading. */
    setScore(score: Score) {
        this.currentConductor?.setScore(score);
        this.mixer.applyScore(score);
    }

    /** The step that's sounding right now. */
    get currentStep() {
        const now = this.context.currentTime;
        while (this.queue.length && this.queue[0].time <= now) {
            this.sounding = this.queue.shift()!.step;
        }
        return this.sounding;
    }

    /** Listen for the player starting or stopping. */
    subscribe(listener: () => void) {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    private tick() {
        const conductor = this.currentConductor;
        if (!conductor) {
            return;
        }

        // If the page stalled for longer than the lookahead, skip ahead rather than playing a burst of late notes.
        const now = this.context.currentTime;
        if (this.nextStepTime < now) {
            console.warn(`Music: the page stalled, skipping ${Math.round((now - this.nextStepTime) * 1000)} ms`);
            this.timing.skips++;
            this.nextStepTime = now + lateMargin;
        }

        while (this.nextStepTime < now + lookahead) {
            const step = conductor.step();
            if (step.finished) {
                this.finish(this.nextStepTime);
                return;
            }

            // The conductor changes song at a bar line: set the mixer up for it as that step plays.
            if (conductor.score !== this.mixer.score) {
                this.mixer.applyScore(conductor.score);
            }
            if (!step.held) {
                this.mixer.play(step, this.nextStepTime);
                this.recordLead(this.nextStepTime - now);
            }
            this.queue.push({ time: this.nextStepTime, step });
            this.nextStepTime += step.duration;
        }
    }

    private recordLead(lead: number) {
        this.timing.steps++;
        this.timing.minLead = Math.min(this.timing.minLead, lead);
        if (lead < lateMargin) {
            this.timing.late++;
            console.warn(`Music: a step was queued only ${Math.round(lead * 1000)} ms ahead`);
        }
    }

    /** The outro has run: stop asking for notes, and stop once the last ones have rung out. */
    private finish(time: number) {
        this.clock.stop();
        this.cancelStop();
        this.stopTimer = setTimeout(() => {
            this.stopTimer = null;
            this.stop();
            this.onFinished?.();
        }, Math.max(0, time - this.context.currentTime + 0.3) * 1000);
    }

    private cancelStop() {
        if (this.stopTimer !== null) {
            clearTimeout(this.stopTimer);
            this.stopTimer = null;
        }
    }

    private notify() {
        for (const listener of this.listeners) {
            listener();
        }
    }
}
