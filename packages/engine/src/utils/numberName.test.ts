import { describe, expect, it } from 'vitest';
import { numberName } from './numberName';

describe('numberName', () => {
    it.each([[1, 'One'], [2, 'Two'], [12, 'Twelve'], [21, 'Twenty-One'], [25, 'Twenty-Five']])('names %i', (number, name) => {
        expect(numberName(number)).toBe(name);
    });

    it('gives digits for a number too big to have a name', () => {
        expect(numberName(26)).toBe('26');
    });
});
