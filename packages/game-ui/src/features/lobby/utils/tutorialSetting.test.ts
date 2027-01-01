import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('tutorialSetting', () => {
    let stored: Map<string, string>;

    beforeEach(() => {
        stored = new Map();
        vi.stubGlobal('localStorage', {
            getItem: (name: string) => stored.get(name) ?? null,
            setItem: (name: string, value: string) => stored.set(name, value),
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    /** As it is when the viewscreen loads, with whatever is stored by then. */
    async function load() {
        vi.resetModules();
        return await import('./tutorialSetting');
    }

    it('is on the first time', async () => {
        expect((await load()).getStartsWithTutorial()).toBe(true);
    });

    it('is still as it was left the next time the game is run', async () => {
        (await load()).rememberStartsWithTutorial(false);
        expect((await load()).getStartsWithTutorial()).toBe(false);

        (await load()).rememberStartsWithTutorial(true);
        expect((await load()).getStartsWithTutorial()).toBe(true);
    });
});
