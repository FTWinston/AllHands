import { registerMusic, type MusicChoices } from '../musicRegistry';
import { orchestraBand } from './bands/orchestraBand';
import { convoyEscort } from './songs/convoyEscort';
import { ionStorm } from './songs/ionStorm';
import { shakedown } from './songs/shakedown';
import { spinMatch } from './songs/spinMatch';
import { station } from './songs/station';
import { sunward } from './songs/sunward';
import type { Band, Song } from '../types/Score';

/**
 * All of the game's music: the band, the songs, and which of them the game plays where.
 * The music only exists on the viewscreen: the engine only gives it encounter progress and what happens to the ship.
 * The viewscreen's entry point registers it (`registerGameMusic`) before playing anything, as do Storybook and the music's tests.
 */
export const music: { readonly bands: Readonly<Record<string, Band>>; readonly songs: Readonly<Record<string, Song>>; readonly choices: MusicChoices } = {
    bands: {
        orchestra: orchestraBand,
    },
    // The pool of songs that encounters pick from, and the stations' song.
    songs: {
        shakedown,
        ionStorm,
        convoyEscort,
        sunward,
        spinMatch,
        station,
    },
    choices: {
        band: 'orchestra',
        // The calmest pool song, ramping up slowly while the crew gathers.
        menu: 'convoyEscort',
        station: 'station',
        // Each encounter's song, by its id. One that isn't named here gets a pool song, picked by its id.
        encounters: {
            slowBoat: 'convoyEscort',
            standingOrders: 'shakedown',
            feverShip: 'ionStorm',
            deadWeight: 'shakedown',
            lastShuttleOut: 'ionStorm',
            quietRunning: 'convoyEscort',
            quarantineGate: 'ionStorm',
            tollCollectors: 'shakedown',
        },
    },
};

/**
 * Register all of the game's music. Registering it again replaces each band and song by its id,
 * which is how Storybook's hot reload swaps in a score that's just been saved.
 */
export function registerGameMusic() {
    registerMusic(music.bands, music.songs, music.choices);
}
