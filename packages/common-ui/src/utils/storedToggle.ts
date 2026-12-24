import { createStoredValue } from './storedValue';

/** Make an on/off setting that's remembered on this device between sessions. */
export function createStoredToggle(storageKey: string, defaultValue: boolean) {
    const setting = createStoredValue(storageKey, defaultValue, stored => stored === 'true');

    return {
        ...setting,
        toggle: () => setting.set(!setting.get()),
    };
}
