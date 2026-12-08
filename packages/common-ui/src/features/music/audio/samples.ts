import { noteNameToMidi } from '../utils/theory';
import type { Instrument } from '../types/Instrument';
import type { DrumSound } from '../types/Score';

/** A decoded recording. */
export interface Recording {
    readonly buffer: AudioBuffer;
    /**
     * Seconds from its start to where its note is heard to start, which it plays that much early to put on the beat.
     * Bowed and blown notes take a while to speak: a violin's attack can be a tenth of a second in, or more.
     */
    readonly lead: number;
}

export interface LoadedSample extends Recording {
    readonly pitch: number;
}

/** An instrument's recordings, decoded, with the pitch each one is at (as a MIDI note, with any tuning), lowest first. */
export interface LoadedInstrument {
    readonly instrument: Instrument;
    readonly samples: readonly LoadedSample[];
    /** Its short notes, if it has any. */
    readonly short: readonly LoadedSample[];
    /** Its drums, if it has any. */
    readonly drums: ReadonlyMap<DrumSound, Recording>;
}

/** The note is heard to start where the recording first gets within 10 dB of its loudest, in its first half second, measured every 5 ms. */
const onsetBelowPeak = 10;
const block = 0.005;

/** How far into a recording its note is heard to start, in seconds. */
export function measureLead(buffer: AudioBuffer) {
    const samples = buffer.getChannelData(0);
    const size = Math.round(buffer.sampleRate * block);
    const end = Math.min(samples.length, Math.round(buffer.sampleRate * 0.5));
    const levels: number[] = [];
    for (let from = 0; from + size <= end; from += size) {
        let power = 0;
        for (let i = from; i < from + size; i++) {
            power += samples[i] * samples[i];
        }
        levels.push(Math.sqrt(power / size));
    }
    const threshold = Math.max(...levels) * 10 ** (-onsetBelowPeak / 20);
    return Math.max(0, levels.findIndex(level => level >= threshold)) * block;
}

/**
 * A buffer of a 16-bit PCM WAV file's samples, at the file's own sample rate. Web Audio's decodeAudioData would resample it
 * to the audio device's rate (twice as many samples for our 24 kHz files), when it plays fine at its own: Web Audio resamples as it plays.
 * Null for any other kind of file.
 */
export function decodeWav(context: BaseAudioContext, file: ArrayBuffer) {
    const view = new DataView(file);
    if (file.byteLength < 12 || view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57415645) { // "RIFF", "WAVE"
        return null;
    }
    let format: { channels: number; sampleRate: number } | null = null;
    for (let at = 12; at + 8 <= file.byteLength;) {
        const id = view.getUint32(at);
        const size = view.getUint32(at + 4, true);
        if (id === 0x666d7420) { // "fmt "
            const pcm = view.getUint16(at + 8, true) === 1 && view.getUint16(at + 22, true) === 16;
            if (!pcm) {
                return null;
            }
            format = { channels: view.getUint16(at + 10, true), sampleRate: view.getUint32(at + 12, true) };
        } else if (id === 0x64617461 && format) { // "data"
            const frames = Math.floor(Math.min(size, file.byteLength - at - 8) / 2 / format.channels);
            const buffer = context.createBuffer(format.channels, frames, format.sampleRate);
            for (let channel = 0; channel < format.channels; channel++) {
                const data = buffer.getChannelData(channel);
                for (let frame = 0; frame < frames; frame++) {
                    data[frame] = view.getInt16(at + 8 + (frame * format.channels + channel) * 2, true) / 32768;
                }
            }
            return buffer;
        }
        at += 8 + size + (size & 1);
    }
    return null;
}

async function decodeOne(context: BaseAudioContext, load: () => Promise<string>): Promise<Recording> {
    const response = await fetch(await load());
    const file = await response.arrayBuffer();
    const buffer = decodeWav(context, file) ?? await context.decodeAudioData(file);
    return { buffer, lead: measureLead(buffer) };
}

async function decode(context: BaseAudioContext, recordings: Readonly<Record<string, () => Promise<string>>>, tuning: Instrument['tuning']) {
    const samples = await Promise.all(Object.entries(recordings).map(async ([note, load]) => {
        const recording = await decodeOne(context, load);
        return { ...recording, pitch: noteNameToMidi(note)! + (tuning?.[note] ?? 0) / 100 };
    }));
    return samples.sort((a, b) => a.pitch - b.pitch);
}

/**
 * Load and decode an instrument's recordings for an audio context. Nothing keeps them but the caller:
 * the mixer holds on to them while its band uses them, and lets go when it doesn't, so they can be freed.
 */
export async function loadInstrument(context: BaseAudioContext, instrument: Instrument): Promise<LoadedInstrument> {
    const [samples, short, drums] = await Promise.all([
        decode(context, instrument.samples ?? {}, instrument.tuning),
        decode(context, instrument.short ?? {}, undefined),
        Promise.all(Object.entries(instrument.drums ?? {}).map(async ([sound, load]) => [sound as DrumSound, await decodeOne(context, load)] as const)),
    ]);
    return { instrument, samples, short, drums: new Map(drums) };
}
