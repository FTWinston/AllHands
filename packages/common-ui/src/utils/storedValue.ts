import { useSyncExternalStore } from 'react';

/** Make a setting that's remembered on this device between sessions. `parse` turns what was stored back into a value, or undefined if it isn't one, for the default to be used. */
export function createStoredValue<T extends string | boolean>(storageKey: string, defaultValue: T, parse: (stored: string) => T | undefined) {
    function load() {
        try {
            const stored = localStorage.getItem(storageKey);
            return (stored === null ? undefined : parse(stored)) ?? defaultValue;
        } catch {
            return defaultValue;
        }
    }

    let value = load();
    const listeners = new Set<() => void>();

    const get = () => value;

    const set = (newValue: T) => {
        value = newValue;

        try {
            localStorage.setItem(storageKey, String(newValue));
        } catch {
            // Storage can be unavailable, e.g. in private browsing. The setting just won't be remembered.
        }

        for (const listener of listeners) {
            listener();
        }
    };

    const subscribe = (listener: () => void) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    };

    return {
        get,
        set,
        useValue: () => useSyncExternalStore(subscribe, get),
    };
}
