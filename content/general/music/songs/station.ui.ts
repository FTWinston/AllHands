import { defineSong } from 'common-ui/features/music/types/Score';
import { harp, percussion } from 'content/general/music/instruments/instruments.ui';

/**
 * Docked at a station: soft percussion, the reactor's timpani and a few harp notes, slow and calm. It's not in the pool for encounters.
 * The game plays it with only the reactor, science and hull layers, at low fixed power, whatever the ship's systems are doing.
 * It loops until the ship warps away, and fades out over the jump.
 */
export const station = defineSong({
    name: 'Station',
    tempo: 76,
    key: 'F major',
    pool: false,

    stages: [{ chords: 'F F Dm Dm Bb Bb C C' }],

    outro: { chords: 'Bb C F' },

    layers: {
        science: {
            voice: 'sampled',
            instrument: harp,
            octave: 1,
            pan: 0.35,
            reverb: 0.4,
            echo: 0.3,
            volume: 1.1,
            cards: false,
            rows: [
                { levels: '1+', vel: 0.35, grid: '| 5--- ---- ---- ---- | .... .... 3--- ---- |' },
                { levels: '2+', vel: 0.25, grid: '| .... .... .... .... | .... .... .... 8--- |' },
                { levels: 'end', vel: 0.4, grid: '| 8--- ---- ---- ---- |' },
            ],
            damage: [],
        },

        hull: {
            voice: 'drums',
            instrument: percussion,
            reverb: 0.12,
            volume: 0.9,
            cards: false,
            rows: [
                { levels: '1+', drum: 'kick', vel: 0.55, grid: '| x... .... .... .... |' },
                { levels: '1+', drum: 'hat', vel: 0.3, grid: '| .... ..o. .... ..o. |' },
                { levels: '2+', drum: 'kick', vel: 0.4, grid: '| .... .... o... .... |' },
                { levels: 'end', drum: 'kick', vel: 0.5, grid: '| x... .... .... .... |' },
            ],
            damage: [],
        },
    },
});
