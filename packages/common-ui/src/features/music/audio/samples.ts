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

async function decodeOne(context: BaseAudioContext, load: () => Promise<string>): Promise<Recording> {
    const response = await fetch(await load());
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    return { buffer, lead: measureLead(buffer) };
}

async function decode(context: BaseAudioContext, recordings: Readonly<Record<string, () => Promise<string>>>, tuning: Instrument['tuning']) {
    const samples = await Promise.all(Object.entries(recordings).map(async ([note, load]) => {
        const recording = await decodeOne(context, load);
        return { ...recording, pitch: noteNameToMidi(note)! + (tuning?.[note] ?? 0) / 100 };
    }));
    return samples.sort((a, b) => a.pitch - b.pitch);
}

const loading = new WeakMap<BaseAudioContext, WeakMap<Instrument, Promise<LoadedInstrument>>>();

/** Load and decode an instrument's recordings for an audio context. Each is only loaded once per context. */
export function loadInstrument(context: BaseAudioContext, instrument: Instrument) {
    let forContext = loading.get(context);
    if (!forContext) {
        forContext = new WeakMap();
        loading.set(context, forContext);
    }

    let loaded = forContext.get(instrument);
    if (!loaded) {
        loaded = Promise.all([
            decode(context, instrument.samples ?? {}, instrument.tuning),
            decode(context, instrument.short ?? {}, undefined),
            Promise.all(Object.entries(instrument.drums ?? {}).map(async ([sound, load]) => [sound as DrumSound, await decodeOne(context, load)] as const)),
        ]).then(([samples, short, drums]) => ({ instrument, samples, short, drums: new Map(drums) }));
        forContext.set(instrument, loaded);
    }
    return loaded;
}
