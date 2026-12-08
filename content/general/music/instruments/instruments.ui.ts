import { defineInstrument, samplesFromFiles } from 'common-ui/features/music/types/Instrument';

/*
 * Recorded orchestral instruments, for `sampled` layers. The recordings are from the Versilian Community Sample Library
 * (VSCO 2 Community Edition, https://github.com/sgossner/VSCO-2-CE), which is public domain (CC0), so free to use commercially.
 * Each is cut down to a couple of seconds of mono at 24 kHz, and the sustained ones crossfaded to loop from 1 second in. See README.md.
 */

export const cellos = defineInstrument({
    name: 'Cello section',
    samples: samplesFromFiles(import.meta.glob<string>('./cellos/*.wav', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.35,
});

export const violins = defineInstrument({
    name: 'Violin section',
    samples: samplesFromFiles(import.meta.glob<string>('./violins/*.wav', { query: '?inline', import: 'default' })),
    loopFrom: 1,
    release: 0.3,
});

export const horn = defineInstrument({
    name: 'French horn',
    samples: samplesFromFiles(import.meta.glob<string>('./horn/*.wav', { query: '?inline', import: 'default' })),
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
