import { describe, expect, it } from 'vitest';
import { isCalled } from './isCalled';

describe('working out which ship an objective means', () => {
    it.each([
        ['Clinic Ship Marrow', 'Marrow'],
        ['Shuttle One', 'the shuttles'],
        ['Keeper Boat Tally', 'the keepers\' boat'],
        ['Customs Platform 7', 'Customs Platform 7'],
    ])('takes %s to be "%s"', (name, description) => {
        expect(isCalled(name, description)).toBe(true);
    });

    it.each([
        ['Harrier One', 'the shuttles'],
        ['Customs Platform 7', 'Customs Platform 8'],
        ['Harrier', 'the'],
    ])('doesn\'t take %s to be "%s"', (name, description) => {
        expect(isCalled(name, description)).toBe(false);
    });
});
