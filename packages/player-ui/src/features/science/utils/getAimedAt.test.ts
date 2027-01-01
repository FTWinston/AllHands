import { describe, expect, it } from 'vitest';
import { getAimedAt } from './getAimedAt';

const targets = [{ id: 'marrow', name: 'Clinic Ship Marrow' }];

describe('getAimedAt', () => {
    it('tells our own ship from another contact, which it names', () => {
        expect(getAimedAt('ours', 'ours', targets)).toBe('ownShip');
        expect(getAimedAt('marrow', 'ours', targets, { marrow: 'Bravo' })).toEqual({ name: 'Clinic Ship Marrow', contactLabel: 'Bravo' });
    });

    it('is unseen for anything that isn\'t one of our targets, such as our own sensor ghost, and null for nothing', () => {
        expect(getAimedAt('ghost', 'ours', targets)).toBe('unseen');
        expect(getAimedAt('', 'ours', targets)).toBeNull();
    });
});
