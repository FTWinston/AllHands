import { registerMusic, type MusicChoices } from '../musicRegistry';
import { orchestraBand } from './bands/orchestraBand';
import { droneChase } from './songs/droneChase';
import { firstWords } from './songs/firstWords';
import { nebulaHunt } from './songs/nebulaHunt';
import { raisedSword } from './songs/raisedSword';
import { relayRun } from './songs/relayRun';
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
        firstWords,
        relayRun,
        droneChase,
        raisedSword,
        nebulaHunt,
        sunward,
        spinMatch,
        station,
    },
    choices: {
        band: 'orchestra',
        // The calmest pool song, ramping up slowly while the crew gathers.
        menu: 'droneChase',
        station: 'station',
        // Each encounter's song, by its id. One that isn't named here gets a pool song, picked by its id.
        encounters: {
            slowBoat: 'droneChase',
            standingOrders: 'firstWords',
            feverShip: 'relayRun',
            deadWeight: 'firstWords',
            lastShuttleOut: 'relayRun',
            quietRunning: 'nebulaHunt',
            quarantineGate: 'raisedSword',
            tollCollectors: 'firstWords',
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
