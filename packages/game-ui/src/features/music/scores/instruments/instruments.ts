import { defineInstrument, samplesFromFiles } from '../../types/Instrument';

/*
 * Recorded orchestral instruments, for `sampled` layers and songs' melodies. The recordings are from the Versilian Community Sample Library
 * (VSCO 2 Community Edition, https://github.com/sgossner/VSCO-2-CE), which is public domain (CC0), so free to use commercially.
 * Each is cut down to a couple of seconds of mono at 24 kHz, the sustained ones crossfaded to loop from
 * 1 second in, each evened out to the same loudness, and compressed to Opus at 64 kbps. Short notes (staccato or spiccato) are in each one's `short` folder. See README.md.
 */

export const violins = defineInstrument({
    name: 'Violin section',
    samples: samplesFromFiles(import.meta.glob<string>('./violins/*.ogg', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./violins/short/*.ogg', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.3,
});

export const trumpet = defineInstrument({
    name: 'Trumpet',
    samples: samplesFromFiles(import.meta.glob<string>('./trumpet/*.ogg', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./trumpet/short/*.ogg', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.2,
});

export const harp = defineInstrument({
    name: 'Harp',
    samples: samplesFromFiles(import.meta.glob<string>('./harp/*.ogg', { query: '?inline', import: 'default' })),
});

export const timpani = defineInstrument({
    name: 'Timpani',
    samples: samplesFromFiles(import.meta.glob<string>('./timpani/*.ogg', { query: '?inline', import: 'default' })),
    // Each drum is named for the nearest note to its principal tone, measured from the recording.
    tuning: { F2: 43, B2: -14, D3: -46, E3: 43, G3: -45 },
});

export const trombone = defineInstrument({
    name: 'Trombones',
    samples: samplesFromFiles(import.meta.glob<string>('./trombone/*.ogg', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./trombone/short/*.ogg', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.2,
});

export const percussion = defineInstrument({
    name: 'Orchestral percussion',
    // Bass drum, snare drum, tenor drum, clash cymbals, suspended cymbal and triangle.
    drums: samplesFromFiles(import.meta.glob<string>('./percussion/*.ogg', { query: '?inline', import: 'default' })),
});

// The songs' melody instruments.

export const cellos = defineInstrument({
    name: 'Cello section',
    samples: samplesFromFiles(import.meta.glob<string>('./cellos/*.ogg', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./cellos/short/*.ogg', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.35,
});

export const clarinet = defineInstrument({
    name: 'Clarinet',
    samples: samplesFromFiles(import.meta.glob<string>('./clarinet/*.ogg', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./clarinet/short/*.ogg', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.2,
});

export const flute = defineInstrument({
    name: 'Flute',
    samples: samplesFromFiles(import.meta.glob<string>('./flute/*.ogg', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./flute/short/*.ogg', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.2,
});

export const oboe = defineInstrument({
    name: 'Oboe',
    samples: samplesFromFiles(import.meta.glob<string>('./oboe/*.ogg', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./oboe/short/*.ogg', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.2,
});

/** A pipe organ's open stop, recorded by Simon Dalzell of Ivy Audio for VSCO 2, which sounds an octave lower than its keys usually would. */
export const organ = defineInstrument({
    name: 'Pipe organ',
    samples: samplesFromFiles(import.meta.glob<string>('./organ/*.ogg', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    // Pipes stop speaking quickly when their key is let go, which keeps detached notes apart.
    release: 0.12,
});
