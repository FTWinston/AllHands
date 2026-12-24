import { Client, type Room } from '@colyseus/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heartbeatInterval, joinTimeout, keepConnected, maxRetryDelay, maxUnansweredPings, rejoinTokenKey } from './keepConnected';

function fakeRoom(reconnectionToken = '') {
    const messages = new Map<string, (() => void)[]>();
    let leaveHandler: ((code: number) => void) | undefined;

    const room = {
        reconnection: { enabled: true },
        reconnectionToken,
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
        receive: (type: string) => messages.get(type)?.forEach(handler => handler()),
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
            return rooms.at(-1)!.room as unknown as Room;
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
        let resolveLate: (room: Room) => void = () => {};
        join.mockImplementationOnce(() => new Promise(resolve => resolveLate = resolve));
        start();

        await wait(joinTimeout + 500);
        expect(rooms).toHaveLength(1);

        const late = fakeRoom();
        resolveLate(late.room as unknown as Room);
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
});
