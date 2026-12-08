import { noteNameToMidi } from '../utils/theory';
import type { Instrument } from '../types/Instrument';

/** An instrument's recordings, decoded, with the pitch each one is at (as a MIDI note, with any tuning), lowest first. */
export interface LoadedInstrument {
    readonly instrument: Instrument;
    readonly samples: readonly { readonly pitch: number; readonly buffer: AudioBuffer }[];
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
        loaded = Promise.all(Object.entries(instrument.samples).map(async ([note, load]) => {
            const response = await fetch(await load());
            const buffer = await context.decodeAudioData(await response.arrayBuffer());
            return { pitch: noteNameToMidi(note)! + (instrument.tuning?.[note] ?? 0) / 100, buffer };
        })).then(samples => ({ instrument, samples: samples.sort((a, b) => a.pitch - b.pitch) }));
        forContext.set(instrument, loaded);
    }
    return loaded;
}
