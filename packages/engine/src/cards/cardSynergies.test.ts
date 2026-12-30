import { describe, expect, it } from 'vitest';
import { findSynergyCardTypes, getSynergyCardTypes, type CardSynergy } from './cardSynergies';

const placeholderSynergies: Record<string, Required<CardSynergy>> = {
    laser: { provides: ['weaponCharge'], wants: [] },
    beam: { provides: ['weaponCharge'], wants: [] },
    torpedo: { provides: ['lock'], wants: [] },
    focusLens: { provides: [], wants: ['weaponCharge'] },
    warhead: { provides: [], wants: ['lock'] },
    freebie: { provides: ['zeroCost'], wants: [] },
    thrifty: { provides: ['weaponCharge'], wants: ['zeroCost'] },
    staple: { provides: [], wants: [] },
};

const pool = Object.keys(placeholderSynergies);

function find(spec: string) {
    return findSynergyCardTypes(spec, pool, type => placeholderSynergies[type]);
}

describe('findSynergyCardTypes', () => {
    it('finds cards that want what the spec provides', () => {
        expect(find('laser')).toEqual(['focusLens']);
        expect(find('torpedo')).toEqual(['warhead']);
    });

    it('finds cards that provide what the spec wants', () => {
        expect(find('focusLens')).toEqual(['laser', 'beam', 'thrifty']);
    });

    it('matches either way round on a card with both sides', () => {
        expect(find('thrifty')).toEqual(['focusLens', 'freebie']);
        expect(find('freebie')).toEqual(['thrifty']);
    });

    it('never matches the spec itself, or untagged cards', () => {
        expect(find('staple')).toEqual([]);
        expect(find('focusLens')).not.toContain('focusLens');
    });
});

describe('getSynergyCardTypes', () => {
    it('matches real cards of the same style, and none with basic cards', () => {
        const matches = getSynergyCardTypes('efficiency');
        expect(matches).toContain('sustainedFire');
        expect(matches).not.toContain('alphaStrike');
        expect(matches).not.toContain('efficiency');

        expect(getSynergyCardTypes('acquireLock')).toContain('alphaStrike');
        expect(getSynergyCardTypes('fusionTorpedo')).toEqual([]);
    });

    it('only offers cards that a shop could sell', () => {
        expect(getSynergyCardTypes('auxPower')).toEqual([]);
        expect(getSynergyCardTypes('warpAway')).toEqual([]);
    });
});
