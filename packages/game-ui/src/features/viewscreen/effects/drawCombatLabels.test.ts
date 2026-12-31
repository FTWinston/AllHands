import { describe, expect, it } from 'vitest';
import { getImpactLabel } from './drawCombatLabels';

describe('getImpactLabel', () => {
    it('says that the hull was damaged only if it was', () => {
        expect(getImpactLabel({ damage: 5 })).toBe('HULL DAMAGE');
        expect(getImpactLabel({ damage: 5, sparedHull: true })).toBe('SYSTEM DAMAGE');
    });

    it('says that the shields held if nothing got through, whatever it would have hit', () => {
        expect(getImpactLabel({ damage: 0 })).toBe('SHIELDS HOLD');
        expect(getImpactLabel({ damage: 0, sparedHull: true })).toBe('SHIELDS HOLD');
    });
});
