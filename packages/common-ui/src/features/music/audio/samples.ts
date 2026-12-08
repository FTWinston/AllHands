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
 * The rate the recordings are made at. They're decoded at it, as Web Audio would otherwise decode them to the audio device's rate,
 * taking twice the memory or more. A buffer plays in any context, resampled as it plays.
 */
const recordingSampleRate = 24000;
let decoder: OfflineAudioContext | null = null;

async function decodeOne(load: () => Promise<string>): Promise<Recording> {
    const response = await fetch(await load());
    const file = await response.arrayBuffer();
    const buffer = await (decoder ??= new OfflineAudioContext(1, 1, recordingSampleRate)).decodeAudioData(file);
    return { buffer, lead: measureLead(buffer) };
}

async function decode(recordings: Readonly<Record<string, () => Promise<string>>>, tuning: Instrument['tuning']) {
    const samples = await Promise.all(Object.entries(recordings).map(async ([note, load]) => {
        const recording = await decodeOne(load);
        return { ...recording, pitch: noteNameToMidi(note)! + (tuning?.[note] ?? 0) / 100 };
    }));
    return samples.sort((a, b) => a.pitch - b.pitch);
}

/**
 * Load and decode an instrument's recordings, which play in any audio context. Nothing keeps them but the caller:
 * the mixer holds on to them while its band uses them, and lets go when it doesn't, so they can be freed.
 */
export async function loadInstrument(instrument: Instrument): Promise<LoadedInstrument> {
    const [samples, short, drums] = await Promise.all([
        decode(instrument.samples ?? {}, instrument.tuning),
        decode(instrument.short ?? {}, undefined),
        Promise.all(Object.entries(instrument.drums ?? {}).map(async ([sound, load]) => [sound as DrumSound, await decodeOne(load)] as const)),
    ]);
    return { instrument, samples, short, drums: new Map(drums) };
}
