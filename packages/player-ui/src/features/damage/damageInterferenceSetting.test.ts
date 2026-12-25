import { createStoredToggle } from 'common-ui/utils/storedToggle';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('common-ui/utils/storedToggle', () => ({
    createStoredToggle: vi.fn(() => ({})),
}));

async function getDefault(reducedMotion: boolean) {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: reducedMotion }) });

    await import('./damageInterferenceSetting');

    return vi.mocked(createStoredToggle).mock.calls[0][1];
}

describe('damage interference setting', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.mocked(createStoredToggle).mockClear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('defaults to on, normally', async () => {
        expect(await getDefault(false)).toBe(true);
    });

    it('defaults to off, if the phone is set to reduce motion', async () => {
        expect(await getDefault(true)).toBe(false);
    });
});
