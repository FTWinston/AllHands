import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimeSynchronizer } from './TimeSynchronizer';
import type { ClientRoom } from '../types/ClientRoom';

/** Connects one to a server that answers pings at once, though its answers can be held up on their way back. */
function connect() {
    const handlers = new Map<string, (message: unknown) => void>();
    let timeScale = 1;
    let clockSetAt = Date.now();
    let clockSetTo = 0;
    let stalledUntil = 0;

    const getServerTime = () => clockSetTo + (Date.now() - clockSetAt) * timeScale;

    const room = {
        onMessage: (type: string, handler: (message: unknown) => void) => handlers.set(type, handler),
        send: (_type: string, { clientSendTime }: { clientSendTime: number }) => {
            const pong = { clientSendTime, serverTime: getServerTime(), timeScale };
            setTimeout(() => handlers.get('pong')!(pong), Math.max(0, stalledUntil - Date.now()));
        },
    };
    const synchronizer = new TimeSynchronizer(room as unknown as ClientRoom);

    return {
        synchronizer,
        /** How far out its idea of the server's time is, in milliseconds. */
        getError: () => Math.abs(synchronizer.getServerTime() - getServerTime()),
        /** Has nothing arrive from the server for a while, and then all of it at once. */
        stall: (duration: number) => stalledUntil = Date.now() + duration,
        /** Puts the server's clock behind where it would have been, as when the computer it's on has been asleep. */
        holdBack: (duration: number) => clockSetTo -= duration,
        changeTimeScale: (scale: number) => {
            clockSetTo = getServerTime();
            clockSetAt = Date.now();
            timeScale = scale;
            handlers.get('timeScale')!({ timeScale });
        },
    };
}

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
        const synchronizer = new TimeSynchronizer(room as unknown as ClientRoom);

        // As if the game had been paused for a minute.
        const serverTime = Date.now() - 60_000;
        handlers.get('pong')!({ clientSendTime: Date.now(), serverTime, timeScale: 1 });

        expect(synchronizer.getServerTime()).toBeCloseTo(serverTime);
    });

    // The longest has two replies arrive late.
    it.each([500, 2000, 5000])('isn\'t put out by the connection stalling for %dms', async (duration) => {
        const { synchronizer, getError, stall } = connect();
        synchronizer.start();
        // It's now about to ping.
        await vi.advanceTimersByTimeAsync(21_400);
        stall(duration);

        let worstError = 0;
        for (let time = 0; time < 40_000; time += 100) {
            await vi.advanceTimersByTimeAsync(100);
            worstError = Math.max(worstError, getError());
        }

        synchronizer.stop();
        expect(worstError).toBeLessThan(1);
    });

    it.each([2000, 20_000, 600_000])('takes on the server\'s time at the next ping after its clock was held back by %dms', async (duration) => {
        const { synchronizer, getError, holdBack } = connect();
        synchronizer.start();
        await vi.advanceTimersByTimeAsync(20_000);

        holdBack(duration);
        // Pings are 3 seconds apart, and it then takes the new time on within another 0.1.
        await vi.advanceTimersByTimeAsync(3100);

        synchronizer.stop();
        expect(getError()).toBeLessThan(1);
    });

    it('takes on a new time scale at once', async () => {
        const { synchronizer, getError, changeTimeScale } = connect();
        synchronizer.start();
        await vi.advanceTimersByTimeAsync(20_000);

        changeTimeScale(0.5);
        await vi.advanceTimersByTimeAsync(0);
        expect(getError()).toBeLessThan(1);

        await vi.advanceTimersByTimeAsync(20_000);
        synchronizer.stop();
        expect(getError()).toBeLessThan(1);
    });
});
