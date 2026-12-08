import { describe, expect, it } from 'vitest';
import { measureLead } from './samples';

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
