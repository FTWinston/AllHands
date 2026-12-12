import { getEncounterIds } from 'engine/encounters/EncounterRegistry';
import { describe, expect, it } from 'vitest';
import { music } from './music';

describe('the game\'s music', () => {
    it('only chooses its own band and songs', () => {
        const { band, menu, station, encounters } = music.choices;
        expect(Object.keys(music.bands)).toContain(band);
        for (const song of [menu, station, ...Object.values(encounters ?? {})]) {
            expect(Object.keys(music.songs)).toContain(song);
        }
    });

    it('only chooses songs for encounters that exist', () => {
        // The engine's content is registered by the tests' setup.
        expect(getEncounterIds()).toEqual(expect.arrayContaining(Object.keys(music.choices.encounters ?? {})));
    });
});
