import { describe, expect, it } from 'vitest';
import { simulate } from './simulate';
import { testConfig } from './testConfig';

describe('an encounter that grades how well crew bots did', { timeout: 60_000 }, () => {
    it('says how well it went, where the encounter grades that', () => {
        const { outcome, score } = simulate(testConfig({ encounterId: 'lastShuttleOut', seed: 1, maxSeconds: 360 }));

        // However it goes, it's no more than it looks.
        expect(outcome === 'success' ? score > 0 && score <= 1 : score === 0).toBe(true);
    });
});
