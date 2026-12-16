import { describe, expect, it } from 'vitest';
import { canSpendCard } from './cardTraits';

describe('canSpendCard', () => {
    it('is false for a damaged or priority card, whether it\'s defined so or became so', () => {
        expect(canSpendCard({ type: 'sustain' })).toBe(true);
        expect(canSpendCard({ type: 'confirmAutoDestruct' })).toBe(false); // Priority

        for (const trait of ['damaged', 'critical', 'priority'] as const) {
            expect(canSpendCard({ type: 'sustain', extraTraits: { [trait]: 0 } })).toBe(false);
        }
    });

    it('is true for an expendable card', () => {
        expect(canSpendCard({ type: 'auxPower' })).toBe(true);
        expect(canSpendCard({ type: 'sustain', extraTraits: { expendable: 0 } })).toBe(true);
    });
});
