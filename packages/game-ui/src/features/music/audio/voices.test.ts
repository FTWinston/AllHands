import { describe, expect, it } from 'vitest';
import { createVoiceKit, sampled, stopBy } from './voices';
import type { LoadedInstrument } from './samples';

/** Enough of an audio context to schedule notes on, recording each node it makes. */
function fakeContext() {
    const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {} });
    const node = () => ({
        disconnected: false,
        connect(next: unknown) {
            return next;
        },
        disconnect() {
            this.disconnected = true;
        },
    });
    const gains: ReturnType<typeof node>[] = [];
    const sources: (ReturnType<typeof node> & { stops: number[]; onended: (() => void) | null })[] = [];
    const context = {
        currentTime: 0,
        createGain: () => {
            const gain = { ...node(), gain: param() };
            gains.push(gain);
            return gain;
        },
        createBiquadFilter: () => ({ ...node(), type: '', frequency: param(), Q: param() }),
        createBufferSource: () => {
            const source = {
                ...node(),
                context,
                playbackRate: param(),
                stops: [] as number[],
                onended: null as (() => void) | null,
                start() {},
                stop(time: number) {
                    this.stops.push(time);
                },
            };
            sources.push(source);
            return source;
        },
    };
    return { context: context as unknown as BaseAudioContext, gains, sources };
}

/** A plucked instrument (no loop), with one recording at middle C, a second long. */
const plucked = {
    instrument: { name: 'Test' },
    samples: [{ pitch: 60, lead: 0, buffer: { duration: 1 } }],
    short: [],
} as unknown as LoadedInstrument;

describe('sampled', () => {
    it('keeps a chord\'s output connected until its last note has ended', () => {
        const { context, gains, sources } = fakeContext();
        const kit = createVoiceKit(context);
        // An octave up plays twice as fast, so ends first.
        sampled(kit, context.createGain(), 0, [72, 60], 1, 1, 1, plucked);
        const output = gains[1];
        expect(sources.map(source => source.stops[0])).toEqual([0.5, 1]);

        sources[0].onended!();
        expect(output.disconnected).toBe(false);
        sources[1].onended!();
        expect(output.disconnected).toBe(true);
        expect(kit.sounding.size).toBe(0);
    });
});

describe('stopBy', () => {
    it('brings a note\'s stop forward, but never puts it back', () => {
        const { context, sources } = fakeContext();
        const kit = createVoiceKit(context);
        sampled(kit, context.createGain(), 0, [60], 1, 1, 1, plucked);
        const [source] = sources;

        stopBy(kit, source as unknown as AudioScheduledSourceNode, 2);
        expect(source.stops).toEqual([1]);
        stopBy(kit, source as unknown as AudioScheduledSourceNode, 0.4);
        expect(source.stops).toEqual([1, 0.4]);
    });
});
