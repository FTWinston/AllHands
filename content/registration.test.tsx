/// <reference types="vite/client" />
import { sharedContent } from 'content/content.shared';
import { uiContent } from 'content/content.ui';
import { describe, expect, it } from 'vitest';
import type { UiContent } from 'common-ui/content/UiContent';

type Modules = Record<string, Record<string, unknown>>;

/** Every piece of content of the given side that the given modules export, by the file and name it's exported as. */
function exportedContent(modules: Modules, side: string) {
    return Object.entries(modules).flatMap(([file, exports]) => Object.entries(exports)
        .filter(([, value]) => (value as { side?: string } | null)?.side === side)
        .map(([name, value]) => ({ name: `${name} (${file})`, value })));
}

/** The pieces that a folder's `cards/`, `effects/` and `ships/` files (and `general/ships` and `general/appearances`) export, which its content puts together. */
function exportedPieces(modules: Modules) {
    return Object.entries(modules)
        .filter(([file]) => /\/(cards|effects|ships|appearances)\/[^/]+$/.test(file))
        .flatMap(([file, exports]) => (['cards', 'effects', 'drawings'] as const)
            .filter(kind => kind in exports)
            .map(kind => ({ name: `${kind} (${file})`, kind, value: exports[kind] })));
}

// Every content file, whether or not anything imports it.
const uiModules: Modules = import.meta.glob('/content/**/*.ui.{ts,tsx}', { eager: true });

describe('UI content registration', () => {
    it.each(exportedContent(uiModules, 'ui'))('lists $name in content.ui.ts', ({ value }) => {
        expect(uiContent).toContain(value);
    });

    it.each(exportedPieces(uiModules))('puts $name into content listed in content.ui.ts', ({ kind, value }) => {
        expect(uiContent.some(content => content[kind] === value)).toBe(true);
    });

    it('describes each piece of shared content in the clients, once', () => {
        for (const shared of sharedContent) {
            expect(uiContent.filter(content => content.shared === shared)).toHaveLength(1);
        }
    });

    const music = Object.entries(uiModules).flatMap(([file, exports]) => Object.entries(exports)
        .filter(([, value]) => ['band', 'song'].includes((value as { kind?: string } | null)?.kind ?? ''))
        .map(([name, value]) => ({ name: `${name} (${file})`, value: value as { kind: 'band' | 'song' } })));

    it.each(music)('registers $name as music in content listed in content.ui.ts', ({ value }) => {
        const registered = uiContent.flatMap(content => Object.values(value.kind === 'band' ? content.bands : content.songs));
        expect(registered).toContain(value);
    });

    const choices = Object.entries(uiModules).flatMap(([file, exports]) => Object.entries(exports)
        .filter(([, value]) => (value as { side?: string } | null)?.side === 'ui')
        .map(([name, value]) => ({ name: `${name} (${file})`, file, choices: (value as UiContent).musicChoices })));

    it.each(choices)('only chooses registered music in $name', ({ choices }) => {
        const bands = uiContent.flatMap(content => Object.keys(content.bands));
        const songs = uiContent.flatMap(content => Object.keys(content.songs));

        if (choices.band) {
            expect(bands).toContain(choices.band);
        }
        for (const song of [choices.menu, choices.station, ...Object.values(choices.encounters ?? {})]) {
            if (song) {
                expect(songs).toContain(song);
            }
        }
    });

    it.each(choices.filter(({ file }) => /\/sectors\/[^/]+\/[^/]+\//.test(file)))('only chooses songs for its own encounter in $name', ({ file, choices }) => {
        // An encounter's folder is named after its id.
        const folder = file.replace(/^.*\/sectors\/[^/]+\/([^/]+)\/.*$/, '$1');
        for (const encounterId of Object.keys(choices.encounters ?? {})) {
            expect(encounterId).toBe(folder);
        }
    });

    it('lists each piece of content once', () => {
        expect(new Set(uiContent).size).toBe(uiContent.length);
    });
});
