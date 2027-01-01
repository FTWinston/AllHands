import { describe, expect, it } from 'vitest';
import { getTraitDescription } from './getTraitDescription';

describe('getTraitDescription', () => {
    it('says how long the effect that a weapon trait leaves lasts', () => {
        for (const trait of ['draining', 'irradiating', 'hacking', 'jolting', 'resonating', 'annihilating', 'marking', 'ensnaring'] as const) {
            expect(getTraitDescription(trait), trait).toMatch(/for \d+ seconds/);
        }
    });
});
