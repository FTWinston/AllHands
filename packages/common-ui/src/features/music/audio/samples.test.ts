import { describe, expect, it } from 'vitest';
import { decodeWav, measureLead } from './samples';

/** A mono recording at 24 kHz, from a function giving each sample. */
function recording(seconds: number, sample: (time: number) => number) {
    const sampleRate = 24000;
    const data = Float32Array.from({ length: seconds * sampleRate }, (_, i) => sample(i / sampleRate));
    return { sampleRate, getChannelData: () => data } as unknown as AudioBuffer;
}

const tone = (time: number) => Math.sin(2 * Math.PI * 220 * time);

describe('measureLead', () => {
    it('finds no lead in a note that starts straight away', () => {
        expect(measureLead(recording(1, tone))).toBe(0);
    });

    it('finds where a note starts after silence', () => {
        expect(measureLead(recording(1, time => time < 0.1 ? 0 : tone(time)))).toBeCloseTo(0.1, 2);
    });

    it('finds where a slow attack gets within 10 dB of its peak', () => {
        // Rising evenly to full over 0.3 s, it's 10 dB under (a third of the way up, near enough) at about 0.095 s.
        expect(measureLead(recording(1, time => Math.min(1, time / 0.3) * tone(time)))).toBeCloseTo(0.095, 1);
    });
});

/** A context that makes plain buffers, as there's no Web Audio here. */
const context = {
    createBuffer: (channels: number, length: number, sampleRate: number) => {
        const data = Array.from({ length: channels }, () => new Float32Array(length));
        return { sampleRate, length, numberOfChannels: channels, getChannelData: (channel: number) => data[channel] };
    },
} as unknown as BaseAudioContext;

/** A 16-bit PCM WAV file of some frames, each a sample per channel. */
function wav(sampleRate: number, frames: readonly (readonly number[])[]) {
    const channels = frames[0].length;
    const bytes = new DataView(new ArrayBuffer(44 + frames.length * channels * 2));
    const text = (at: number, value: string) => [...value].forEach((char, index) => bytes.setUint8(at + index, char.charCodeAt(0)));
    text(0, 'RIFF');
    bytes.setUint32(4, bytes.byteLength - 8, true);
    text(8, 'WAVE');
    text(12, 'fmt ');
    bytes.setUint32(16, 16, true);
    bytes.setUint16(20, 1, true);
    bytes.setUint16(22, channels, true);
    bytes.setUint32(24, sampleRate, true);
    bytes.setUint32(28, sampleRate * channels * 2, true);
    bytes.setUint16(32, channels * 2, true);
    bytes.setUint16(34, 16, true);
    text(36, 'data');
    bytes.setUint32(40, frames.length * channels * 2, true);
    frames.flat().forEach((sample, index) => bytes.setInt16(44 + index * 2, sample * 32768, true));
    return bytes.buffer;
}

describe('decodeWav', () => {
    it('keeps a WAV file at its own sample rate, rather than resampling it to the audio device', () => {
        const buffer = decodeWav(context, wav(24000, [[0.5, -0.25], [-1, 0]]))!;
        expect(buffer.sampleRate).toBe(24000);
        expect([...buffer.getChannelData(0)]).toEqual([0.5, -1]);
        expect([...buffer.getChannelData(1)]).toEqual([-0.25, 0]);
    });

    it('leaves anything else for Web Audio to decode', () => {
        expect(decodeWav(context, new TextEncoder().encode('not a wav file').buffer)).toBeNull();
    });
});
