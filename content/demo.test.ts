/// <reference types="vite/client" />
import { engineContent } from 'content/content.engine';
import { sharedContent } from 'content/content.shared';
import { engineContent as demoEngineContent } from 'content/demo.engine';
import { sharedContent as demoSharedContent } from 'content/demo.shared';
import { isFullOnly } from 'content/isFullOnly.shared';
import { describe, expect, it } from 'vitest';
import type { AnySharedContent } from 'common-data/content/SharedContent';
import type { EngineContent } from 'engine/content/EngineContent';

/** What everything in the given content is called: its cards, status effects, drawings, ship designs, encounters and sectors. */
const getNames = (shared: readonly AnySharedContent[], engine: readonly EngineContent[]) => new Set([
    ...shared.flatMap(content => [content.cards, content.effects, content.appearances].flatMap(Object.keys)),
    ...engine.flatMap(content => [...Object.keys(content.designs), ...content.encounters.map(({ id }) => id), ...content.sectors.map(({ id }) => id)]),
]);

const demoNames = getNames(demoSharedContent, demoEngineContent);
const fullOnlyNames = [...getNames(sharedContent, engineContent)].filter(name => !demoNames.has(name));

const sources: Record<string, string> = import.meta.glob([
    '/content/**/*.{shared,engine,ui}.{ts,tsx}',
    // What else the demo's games are put together from: other code can name a card without needing it to be there.
    '/packages/common-data/src/features/ships/utils/playerShips.ts',
    '/packages/engine/src/campaign/shipDesigns.ts',
    '/packages/game-ui/src/features/music/scores/music.ts',
], { eager: true, query: '?raw', import: 'default' });

// Types are worked out from the full game's content, so the compiler doesn't notice when something in the demo names a card (or anything else) that it doesn't have.
describe('demo content', () => {
    it('has the first sector and no others', () => {
        expect(demoEngineContent.flatMap(content => content.sectors).map(({ id }) => id)).toEqual(['sector1']);
        expect(fullOnlyNames).toEqual(expect.arrayContaining(['sector2', 'sector3']));
    });

    it.each(Object.entries(sources).filter(([file]) => !isFullOnly(file)))('names nothing that only the full game has in %s', (_file, source) => {
        // Either as a string, or as the key of an object, such as the music's choices for each encounter.
        const named = [...source.matchAll(/(['"`])([\w-]+)\1|(?:^|[{,])\s*(\w+):/gm)].map(([, , text, key]) => text ?? key);
        expect(fullOnlyNames.filter(name => named.includes(name))).toEqual([]);
    });
});
