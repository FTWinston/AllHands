import { defineInstrument, samplesFromFiles } from 'common-ui/features/music/types/Instrument';

/*
 * Recorded orchestral instruments, for `sampled` layers. The recordings are from the Versilian Community Sample Library
 * (VSCO 2 Community Edition, https://github.com/sgossner/VSCO-2-CE), which is public domain (CC0), so free to use commercially.
 * Each is cut down to a couple of seconds of mono at 24 kHz, the sustained ones crossfaded to loop from
 * 1 second in, and each evened out to the same loudness. Short notes (staccato or spiccato) are in each one's `short` folder. See README.md.
 */

export const violins = defineInstrument({
    name: 'Violin section',
    samples: samplesFromFiles(import.meta.glob<string>('./violins/*.wav', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./violins/short/*.wav', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.3,
});

export const trumpet = defineInstrument({
    name: 'Trumpets',
    samples: samplesFromFiles(import.meta.glob<string>('./trumpet/*.wav', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./trumpet/short/*.wav', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.2,
});

export const harp = defineInstrument({
    name: 'Harp',
    samples: samplesFromFiles(import.meta.glob<string>('./harp/*.wav', { query: '?inline', import: 'default' })),
});

export const timpani = defineInstrument({
    name: 'Timpani',
    samples: samplesFromFiles(import.meta.glob<string>('./timpani/*.wav', { query: '?inline', import: 'default' })),
    // Each drum is named for the nearest note to its principal tone, measured from the recording.
    tuning: { F2: 43, B2: -14, D3: -46, E3: 43, G3: -45 },
});

export const trombone = defineInstrument({
    name: 'Trombones',
    samples: samplesFromFiles(import.meta.glob<string>('./trombone/*.wav', { query: '?inline', import: 'default' })),
    short: samplesFromFiles(import.meta.glob<string>('./trombone/short/*.wav', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.2,
});

export const percussion = defineInstrument({
    name: 'Orchestral percussion',
    // Bass drum, snare drum, tenor drum, clash cymbals, suspended cymbal and triangle.
    drums: samplesFromFiles(import.meta.glob<string>('./percussion/*.wav', { query: '?inline', import: 'default' })),
});
