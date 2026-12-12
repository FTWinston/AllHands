import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Conductor, type ConductorStep } from './Conductor';
import { MusicPlayer } from './MusicPlayer';
import { getBand, getSong } from './musicRegistry';
import { registerGameMusic } from './scores/music';
import { validateScore } from './utils/validateScore';
import type { Score } from './types/ValidScore';

/** The fake clock and mixer the player makes, so the tests can tick it and see what it asked for. */
const fakes = vi.hoisted(() => ({
    clock: null as null | { running: boolean; tick: () => void },
    mixer: null as null | { calls: unknown[][]; played: { time: number; step: unknown }[] },
}));

vi.mock('./audio/NoteClock', () => ({
    NoteClock: class {
        running = false;
        constructor(readonly tick: () => void) {
            fakes.clock = this;
        }

        start() {
            this.running = true;
        }

        stop() {
            this.running = false;
        }

        dispose() {}
    },
}));

vi.mock('./audio/MusicMixer', () => ({
    silenceSeconds: 0.03,
    MusicMixer: class {
        calls: unknown[][] = [];
        played: { time: number; step: unknown }[] = [];
        score: unknown = null;
        output = { disconnect() {} };
        constructor() {
            fakes.mixer = this;
        }

        applyScore(score: unknown) {
            this.score = score;
            this.calls.push(['applyScore']);
        }

        play(step: unknown, time: number) {
            this.played.push({ time, step });
        }

        silence(time?: number) {
            this.calls.push(['silence', time]);
        }

        fadeOut(seconds: number) {
            this.calls.push(['fadeOut', seconds]);
        }

        resetFade(time?: number) {
            this.calls.push(['resetFade', time]);
        }

        releaseInstruments() {}
    },
}));

vi.mock('common-ui/features/sound/audio', () => ({ getAudioContext: () => null }));

registerGameMusic();

const lookahead = 0.15;

describe('MusicPlayer', () => {
    let score: Score;
    let context: { currentTime: number };
    let player: MusicPlayer;

    const clock = () => fakes.clock!;
    const mixer = () => fakes.mixer!;

    /** Move the audio clock on, ticking every 25 ms as the real clock does while it runs. */
    function playFor(seconds: number) {
        const end = context.currentTime + seconds;
        while (context.currentTime < end - 1e-9) {
            context.currentTime = Math.min(end, context.currentTime + 0.025);
            if (clock().running) {
                clock().tick();
            }
        }
    }

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        // Only checked for, to resume a suspended context.
        vi.stubGlobal('AudioContext', class {});
        score = validateScore(getBand('orchestra')!, getSong('firstWords')!).score!;
        context = { currentTime: 10 };
        player = new MusicPlayer(context as unknown as BaseAudioContext, {} as AudioNode);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('schedules each step ahead of time, one after another', () => {
        player.start(new Conductor(score));
        playFor(2);

        const times = mixer().played.map(played => played.time);
        const duration = (mixer().played[0].step as ConductorStep).duration;
        expect(times.length).toBeGreaterThan(10);
        times.slice(1).forEach((time, i) => expect(time - times[i]).toBeCloseTo(duration));
        expect(Math.max(...times)).toBeLessThan(context.currentTime + lookahead);
        expect(Math.max(...times)).toBeGreaterThan(context.currentTime);
        expect(player.timing.late).toBe(0);
    });

    it('lets go of each step once it sounds, so its queue only holds what\'s ahead', () => {
        player.start(new Conductor(score));
        const duration = new Conductor(score).stepDuration;
        playFor(60);

        expect(player.queuedSteps).toBeLessThanOrEqual(Math.ceil(lookahead / duration) + 1);
        const sounding = mixer().played.filter(played => played.time <= context.currentTime).at(-1)!;
        expect(player.currentStep).toBe(sounding.step);
    });

    it('skips ahead after a stall, rather than playing a burst of late notes', () => {
        player.start(new Conductor(score));
        playFor(1);
        const before = mixer().played.length;

        context.currentTime += 2;
        clock().tick();

        expect(player.timing.skips).toBe(1);
        const after = mixer().played.slice(before);
        expect(after.length).toBeLessThanOrEqual(2);
        expect(after.every(played => played.time > context.currentTime)).toBe(true);
    });

    it('cuts off anything still sounding when it starts, then brings the mix back up', () => {
        player.start(new Conductor(score));
        expect(mixer().calls).toEqual([['silence', 10], ['applyScore'], ['resetFade', 10.03]]);
    });

    it('stops once the outro has finished and rung out, and says so', () => {
        const finished = vi.fn();
        player.onFinished = finished;
        const conductor = new Conductor(score);
        player.start(conductor);
        playFor(1);
        conductor.end('success');
        playFor(20);

        expect(conductor.finished).toBe(true);
        expect(clock().running).toBe(false);
        expect(player.playing).toBe(true);
        expect(finished).not.toHaveBeenCalled();

        vi.runAllTimers();
        expect(finished).toHaveBeenCalledOnce();
        expect(player.playing).toBe(false);
    });

    it('cuts off what\'s sounding when stopped, e.g. when the music is turned off', () => {
        player.start(new Conductor(score));
        playFor(1);
        mixer().calls.length = 0;

        player.stop();
        expect(player.playing).toBe(false);
        expect(clock().running).toBe(false);
        expect(player.currentStep).toBeNull();
        expect(mixer().calls).toEqual([['silence', undefined]]);
    });

    it('fades out what\'s sounding when faded out, and does nothing if it isn\'t playing', () => {
        player.start(new Conductor(score));
        playFor(1);
        mixer().calls.length = 0;

        player.fadeOut(1.2);
        expect(player.playing).toBe(false);
        expect(clock().running).toBe(false);
        expect(mixer().calls).toEqual([['fadeOut', 1.2]]);

        player.fadeOut(1.2);
        expect(mixer().calls).toHaveLength(1);
    });

    it('doesn\'t stop a new song when the last one\'s outro would have finished', () => {
        const finished = vi.fn();
        player.onFinished = finished;
        const conductor = new Conductor(score);
        player.start(conductor);
        conductor.end('success');
        playFor(20);

        player.start(new Conductor(score));
        vi.runAllTimers();
        expect(finished).not.toHaveBeenCalled();
        expect(player.playing).toBe(true);
    });
});
