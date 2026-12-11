import { describe, expect, it } from 'vitest';
import { anyMessage, optional, shape } from './messageShape';

describe('shape', () => {
    const accepts = shape({ cardId: 'integer', amount: 'number', targetId: 'string', hidden: 'boolean', slot: ['modifier', 'delivery'], elite: optional('boolean') });
    const valid = { cardId: 3, amount: 1.5, targetId: 'a', hidden: false, slot: 'delivery' };

    it('accepts a message with every field as it should be, ignoring any others', () => {
        expect(accepts(valid)).toBe(true);
        expect(accepts({ ...valid, elite: true, extra: 'ignored' })).toBe(true);
    });

    it('turns down a message that is missing a required field, but not an optional one', () => {
        const { targetId: _targetId, ...withoutTarget } = valid;
        expect(accepts(withoutTarget)).toBe(false);
        expect(accepts({ ...valid, elite: undefined })).toBe(true);
    });

    it.each([
        ['a fractional integer', { cardId: 1.5 }],
        ['an integer given as a string', { cardId: '3' }],
        ['a number that is not finite', { amount: Infinity }],
        ['a string given as a number', { targetId: 3 }],
        ['a boolean given as a string', { hidden: 'false' }],
        ['a string that is not one of those listed', { slot: 'substance' }],
        ['an optional field of the wrong kind', { elite: 'yes' }],
    ])('turns down %s', (_description, change) => {
        expect(accepts({ ...valid, ...change })).toBe(false);
    });

    it.each([null, undefined, 3, 'message'])('turns down %s in place of a message', (message) => {
        expect(accepts(message)).toBe(false);
    });
});

describe('anyMessage', () => {
    it('accepts anything, including nothing', () => {
        expect(anyMessage(undefined)).toBe(true);
        expect(anyMessage({ anything: 1 })).toBe(true);
    });
});
