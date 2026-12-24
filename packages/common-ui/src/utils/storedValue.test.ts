import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStoredValue } from './storedValue';

const key = 'test.value';
const sizes = ['small', 'large'] as const;
type Size = typeof sizes[number];

const createSize = () => createStoredValue<Size>(key, 'large', stored => sizes.find(size => size === stored));

// createStoredToggle's tests cover the rest.
describe('createStoredValue', () => {
    let stored: Map<string, string>;

    beforeEach(() => {
        stored = new Map();
        vi.stubGlobal('localStorage', {
            getItem: (name: string) => stored.get(name) ?? null,
            setItem: (name: string, value: string) => stored.set(name, value),
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('remembers a choice', () => {
        createSize().set('small');

        expect(createSize().get()).toBe('small');
    });

    it('falls back on the default if what was stored is no longer a choice', () => {
        stored.set(key, 'medium');

        expect(createSize().get()).toBe('large');
    });
});
