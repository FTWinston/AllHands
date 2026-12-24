import { Client } from '@colyseus/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heartbeatInterval, joinTimeout, keepConnected, maxRetryDelay, maxSilentWakeChecks, maxUnansweredPings, rejoinTokenKey, wakeCheckInterval } from './keepConnected';
import type { ClientRoom } from '../types/ClientRoom';

function fakeRoom(reconnectionToken = '') {
    const messages = new Map<string, (() => void)[]>();
    let leaveHandler: ((code: number) => void) | undefined;

    const room = {
        reconnection: { enabled: true },
        reconnectionToken,
        // Everything the server sends comes through here first, before being passed on to whatever listens for it.
        connection: { events: { onmessage: (type: string) => messages.get(type)?.forEach(handler => handler()) } },
        onMessage: (type: string, handler: () => void) => messages.set(type, [...messages.get(type) ?? [], handler]),
        onLeave: (handler: (code: number) => void) => leaveHandler = handler,
        removeAllListeners: () => {
            messages.clear();
            leaveHandler = undefined;
        },
        send: vi.fn(),
        leave: vi.fn(),
    };

    return {
        room,
        receive: (type: string) => room.connection.events.onmessage(type),
        drop: () => leaveHandler?.(1006),
    };
}

describe('keepConnected', () => {
    let rooms: ReturnType<typeof fakeRoom>[];
    const join = vi.fn();
    const onRoom = vi.fn();
    const onLost = vi.fn();
    let dispose: () => void;
    let stored: Map<string, string>;

    const start = () => {
        dispose = keepConnected({ url: 'ws://localhost', join, onRoom, onLost });
    };

    /** Lets a join resolve, and any timers due within the time run. */
    const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        stored = new Map();
        vi.stubGlobal('sessionStorage', {
            getItem: (key: string) => stored.get(key) ?? null,
            setItem: (key: string, value: string) => stored.set(key, value),
        });
        rooms = [];
        join.mockReset().mockImplementation(async () => {
            rooms.push(fakeRoom(`token ${rooms.length}`));
            return rooms.at(-1)!.room as unknown as ClientRoom;
        });
        onRoom.mockReset();
        onLost.mockReset();
    });

    afterEach(() => {
        dispose();
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it("joins, with the SDK's own reconnection off", async () => {
        start();
        await wait();

        expect(onRoom).toHaveBeenCalledExactlyOnceWith(rooms[0].room);
        expect(rooms[0].room.reconnection.enabled).toBe(false);
    });

    it("joins once if it's left and started again straight away, as React does with whatever it mounts in development", async () => {
        start();
        dispose();
        start();
        await wait();

        expect(join).toHaveBeenCalledOnce();
        expect(onRoom).toHaveBeenCalledExactlyOnceWith(rooms[0].room);
    });

    it('joins again after the connection drops', async () => {
        start();
        await wait();
        rooms[0].receive('joined');

        rooms[0].drop();
        expect(onLost).toHaveBeenCalledExactlyOnceWith(true, undefined);

        await wait(500);
        expect(rooms).toHaveLength(2);
        expect(onRoom).toHaveBeenLastCalledWith(rooms[1].room);
    });

    it('tells the server who we were last time, including after the page reloads', async () => {
        start();
        await wait();
        expect(join).toHaveBeenLastCalledWith(expect.any(Client), undefined);
        rooms[0].receive('joined');

        rooms[0].drop();
        await wait(500);
        expect(join).toHaveBeenLastCalledWith(expect.any(Client), 'token 0');

        dispose();
        start();
        await wait();
        expect(join).toHaveBeenLastCalledWith(expect.any(Client), 'token 1');
        expect(stored.has(rejoinTokenKey)).toBe(true);
    });

    it('can be left as soon as it fails to join', async () => {
        join.mockImplementation(() => Promise.reject(new Error('unreachable')));
        onLost.mockImplementation(() => dispose());
        start();

        await wait(60_000);

        expect(onLost).toHaveBeenCalledExactlyOnceWith(false, new Error('unreachable'));
        expect(join).toHaveBeenCalledTimes(1);
    });

    it('fails to join at an address that isn\'t one, rather than throwing', async () => {
        onLost.mockImplementation(() => dispose());
        dispose = keepConnected({ url: 'ws://192.168.1.300:23552', join, onRoom, onLost });
        await wait();

        expect(onLost).toHaveBeenCalledExactlyOnceWith(false, expect.any(TypeError));
        expect(join).not.toHaveBeenCalled();
    });

    it('keeps trying while it cannot join, waiting longer each time up to a limit', async () => {
        join.mockImplementation(() => Promise.reject(new Error('unreachable')));
        start();

        await wait(60_000);
        const attempts = join.mock.calls.length;
        await wait(maxRetryDelay * 3);

        expect(join.mock.calls.length).toBe(attempts + 3);
    });

    it('tries again if the server never welcomes it, and leaves a join that completes too late', async () => {
        let resolveLate: (room: ClientRoom) => void = () => {};
        join.mockImplementationOnce(() => new Promise(resolve => resolveLate = resolve));
        start();

        await wait(joinTimeout + 500);
        expect(rooms).toHaveLength(1);

        const late = fakeRoom();
        resolveLate(late.room as unknown as ClientRoom);
        await wait();

        expect(late.room.leave).toHaveBeenCalled();
        expect(onRoom).toHaveBeenCalledExactlyOnceWith(rooms[0].room);
    });

    it('gives up on a connection that stops answering pings', async () => {
        start();
        await wait();
        rooms[0].receive('joined');

        await wait(heartbeatInterval * (maxUnansweredPings + 1));

        expect(onLost).toHaveBeenCalledTimes(1);
        expect(rooms[0].room.leave).toHaveBeenCalledWith(false);
    });

    it('keeps a connection that answers its pings', async () => {
        start();
        await wait();
        rooms[0].receive('joined');
        rooms[0].room.send.mockImplementation(() => rooms[0].receive('pong'));

        await wait(heartbeatInterval * 10);

        expect(onLost).not.toHaveBeenCalled();
    });

    it('leaves for good when told to', async () => {
        start();
        await wait();
        rooms[0].receive('joined');

        dispose();
        await wait(60_000);

        expect(rooms[0].room.leave).toHaveBeenCalledWith(true);
        expect(join).toHaveBeenCalledTimes(1);
        expect(onLost).not.toHaveBeenCalled();
    });

    describe('when the page wakes', () => {
        const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
        const setVisible = (visible: boolean) => {
            page.visibilityState = visible ? 'visible' : 'hidden';
            page.dispatchEvent(new Event('visibilitychange'));
        };

        /** Long enough for a connection to be given up on, if nothing arrives from when the page wakes. */
        const wakeTimeout = wakeCheckInterval * maxSilentWakeChecks;

        const connect = async () => {
            start();
            await wait();
            rooms[0].receive('joined');
        };

        beforeEach(() => {
            page.visibilityState = 'visible';
            vi.stubGlobal('document', page);
        });

        it('pings at once, and gives up on the connection sooner than usual if nothing at all arrives', async () => {
            await connect();
            setVisible(false);
            expect(rooms[0].room.send).not.toHaveBeenCalled();

            setVisible(true);
            expect(rooms[0].room.send).toHaveBeenCalledExactlyOnceWith('ping', { clientSendTime: Date.now() });

            await wait(wakeTimeout - 1);
            expect(onLost).not.toHaveBeenCalled();
            await wait(1);
            expect(onLost).toHaveBeenCalledExactlyOnceWith(true, undefined);
            expect(rooms[0].room.leave).toHaveBeenCalledWith(false);

            await wait(500);
            expect(rooms).toHaveLength(2);
        });

        it('keeps a slow connection, as long as something arrives, even if it isn\'t the reply', async () => {
            await connect();
            setVisible(false);
            setVisible(true);

            await wait(wakeTimeout - 1);
            rooms[0].receive('shipHit');
            await wait(heartbeatInterval);

            expect(onLost).not.toHaveBeenCalled();
        });

        it('starts again if the page is hidden and shown again, so only counts the time since it was last shown', async () => {
            await connect();
            for (let i = 0; i < 5; i++) {
                setVisible(false);
                await wait(10);
                setVisible(true);
                await wait(wakeTimeout / 2);
            }
            expect(onLost).not.toHaveBeenCalled();

            await wait(wakeTimeout / 2);
            expect(onLost).toHaveBeenCalledTimes(1);
        });

        it('leaves the connection be if the page is hidden again before it can tell', async () => {
            await connect();
            setVisible(false);
            setVisible(true);
            setVisible(false);

            // Only the usual pings count while it's hidden.
            await wait(heartbeatInterval - 1);
            expect(onLost).not.toHaveBeenCalled();
        });

        it('doesn\'t count pings that went unanswered while it was asleep', async () => {
            await connect();

            // The next heartbeat would give up, and is overdue once it wakes.
            setVisible(false);
            await wait(heartbeatInterval * (maxUnansweredPings + 1) - 1);
            setVisible(true);
            await wait(1);
            expect(onLost).not.toHaveBeenCalled();

            rooms[0].receive('pong');
            await wait(heartbeatInterval);
            expect(onLost).not.toHaveBeenCalled();
        });

        it('tries again at once if it was waiting to, and otherwise leaves an attempt that\'s under way to finish', async () => {
            await connect();
            rooms[0].drop();
            rooms[0].room.send.mockClear();
            let finishJoining: () => void = () => {};
            join.mockImplementationOnce(() => new Promise((resolve) => {
                rooms.push(fakeRoom());
                finishJoining = () => resolve(rooms[1].room as unknown as ClientRoom);
            }));

            setVisible(false);
            setVisible(true);
            expect(join).toHaveBeenCalledTimes(2);

            for (let i = 0; i < 3; i++) {
                setVisible(false);
                setVisible(true);
            }
            await wait(wakeTimeout * 2);
            expect(join).toHaveBeenCalledTimes(2);

            // It can't be pinged until the server has welcomed it.
            finishJoining();
            await wait();
            setVisible(false);
            setVisible(true);
            await wait(wakeTimeout);
            expect(rooms[1].room.send).not.toHaveBeenCalled();
            expect(rooms[0].room.send).not.toHaveBeenCalled();
            expect(onLost).toHaveBeenCalledTimes(1);
        });

        it('stops checking once it has left', async () => {
            await connect();
            setVisible(false);
            setVisible(true);
            dispose();
            setVisible(false);
            setVisible(true);
            await wait(wakeTimeout * 2);

            expect(rooms[0].room.send).toHaveBeenCalledTimes(1);
            expect(onLost).not.toHaveBeenCalled();
        });
    });
});
