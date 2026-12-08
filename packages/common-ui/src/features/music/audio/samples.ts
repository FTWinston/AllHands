import { noteNameToMidi } from '../utils/theory';
import type { Instrument } from '../types/Instrument';
import type { DrumSound } from '../types/Score';

export interface LoadedSample {
    readonly pitch: number;
    readonly buffer: AudioBuffer;
}

/** An instrument's recordings, decoded, with the pitch each one is at (as a MIDI note, with any tuning), lowest first. */
export interface LoadedInstrument {
    readonly instrument: Instrument;
    readonly samples: readonly LoadedSample[];
    /** Its short notes, if it has any. */
    readonly short: readonly LoadedSample[];
    /** Its drums, if it has any. */
    readonly drums: ReadonlyMap<DrumSound, AudioBuffer>;
}

async function decodeOne(context: BaseAudioContext, load: () => Promise<string>) {
    const response = await fetch(await load());
    return context.decodeAudioData(await response.arrayBuffer());
}

async function decode(context: BaseAudioContext, recordings: Readonly<Record<string, () => Promise<string>>>, tuning: Instrument['tuning']) {
    const samples = await Promise.all(Object.entries(recordings).map(async ([note, load]) => {
        const buffer = await decodeOne(context, load);
        return { pitch: noteNameToMidi(note)! + (tuning?.[note] ?? 0) / 100, buffer };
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
