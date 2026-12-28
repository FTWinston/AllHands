import { describe, expect, it } from 'vitest';
import { canDiscardCard, canSpendCard } from './cardTraits';

describe('canDiscardCard', () => {
    it('is false only for a card that an encounter is keeping in the hand', () => {
        expect(canDiscardCard({ type: 'sustain' })).toBe(true);
        expect(canDiscardCard({ type: 'sustain', extraTraits: { expendable: 0 } })).toBe(true);
        expect(canDiscardCard({ type: 'sustain', extraTraits: { primary: 0, expendable: 0 } })).toBe(false);

        // Slow and Steady is always primary, so a copy of it isn't being kept.
        expect(canDiscardCard({ type: 'slowAndSteady', extraTraits: { expendable: 0 } })).toBe(true);
    });
});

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
