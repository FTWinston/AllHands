import { Room } from '@colyseus/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimeSynchronizer } from './TimeSynchronizer';

describe('TimeSynchronizer', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('takes on the server\'s time as soon as it hears it, however far behind the game is', () => {
        const handlers = new Map<string, (message: unknown) => void>();
        const room = { onMessage: (type: string, handler: (message: unknown) => void) => handlers.set(type, handler), send: vi.fn() };
        const synchronizer = new TimeSynchronizer(room as unknown as Room);

        // As if the game had been paused for a minute.
        const serverTime = Date.now() - 60_000;
        handlers.get('pong')!({ clientSendTime: Date.now(), serverTime, timeScale: 1 });

        expect(synchronizer.getServerTime()).toBeCloseTo(serverTime);
    });
});
