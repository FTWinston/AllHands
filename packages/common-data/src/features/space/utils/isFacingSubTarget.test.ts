import { describe, expect, it } from 'vitest';
import { getSideAspect } from '../../ships/types/SystemSide';
import { isFacingSubTarget, vulnerabilityFacingArc } from './isFacingSubTarget';

describe('isFacingSubTarget', () => {
    const fromBow = getSideAspect('bow');

    it('lets a system be hit from anywhere but the far side of its ship', () => {
        const isFacing = (side: 'bow' | 'port' | 'starboard' | 'stern') => isFacingSubTarget(fromBow, { id: 'helm', system: 'helm', aspect: getSideAspect(side) });

        expect(isFacing('bow')).toBe(true);
        expect(isFacing('port')).toBe(true);
        expect(isFacing('starboard')).toBe(true);
        expect(isFacing('stern')).toBe(false);
    });

    it('goes by its own arc, if it has one', () => {
        expect(isFacingSubTarget(fromBow, { id: 'helm:weak', system: 'helm', aspect: getSideAspect('port'), arc: vulnerabilityFacingArc })).toBe(false);
    });

    it('lets one that is on no side be hit from anywhere, including as clients get it, without an aspect at all', () => {
        for (const angle of [fromBow, 0, 1, -1]) {
            expect(isFacingSubTarget(angle, { id: 'helm', system: 'helm', aspect: null })).toBe(true);
            expect(isFacingSubTarget(angle, { id: 'helm', system: 'helm', aspect: undefined })).toBe(true);
        }
    });
});
