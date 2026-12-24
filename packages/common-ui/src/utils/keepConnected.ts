import { Client, type Room } from '@colyseus/sdk';

/** How long to wait to be welcomed into the room before trying again. */
export const joinTimeout = 10_000;
/** The longest wait between attempts to rejoin. */
export const maxRetryDelay = 4_000;
/** How often the server is pinged, to notice a connection that has died without closing. */
export const heartbeatInterval = 2_000;
/** How many pings can go unanswered before the connection is given up on. */
export const maxUnansweredPings = 2;
/** How often a connection is checked once the page wakes, for whether anything has arrived. */
export const wakeCheckInterval = 500;
/** How many of those checks can find nothing before the connection is given up on. */
export const maxSilentWakeChecks = 3;

/** Kept for the tab, so it survives a reload but isn't shared with other players' windows in the same browser. */
export const rejoinTokenKey = 'all-hands:rejoin-token';

interface Connection<TState> {
    /** The server's address. */
    url: string;
    /** Join the room, passing on the token from the last connection, if there was one, for the server to recognise us by. */
    join(client: Client, rejoinToken: string | undefined): Promise<Room<unknown, TState>>;
    /** Set up a room that has just been joined. The server sends `joined` once it has welcomed us. */
    onRoom(room: Room<unknown, TState>): void;
    /** The room's connection is gone, or couldn't be made, in which case the error says why. Another attempt follows, unless we leave. */
    onLost(hadJoined: boolean, error?: unknown): void;
}

/**
 * Joins a game room, and joins it again for as long as it takes whenever the connection is lost.
 * Each attempt is a fresh join, which works the same however long we were away, including after a page reload.
 * Returns a function that leaves for good.
 */
export function keepConnected<TState>({ url, join, onRoom, onLost }: Connection<TState>): () => void {
    /** Fails if the address isn't one, just as joining fails if there's nothing at the address. */
    const joinRoom = async () => {
        const client = new Client(url, {
            // An attempt that's been given up on mustn't get through later, alongside the one that replaced it.
            fetchFn: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(joinTimeout) }),
        });
        return join(client, sessionStorage.getItem(rejoinTokenKey) ?? undefined);
    };

    let room: Room<unknown, TState> | null = null;
    /** Identifies the current attempt, so anything from an earlier one is ignored. */
    let attempt = 0;
    let failures = 0;
    let hasJoined = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let joinTimer: ReturnType<typeof setTimeout> | undefined;
    let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
    let wakeTimer: ReturnType<typeof setInterval> | undefined;
    /** Finds out whether the current connection still works. Undefined unless the server has welcomed us, as only then is it meant to. */
    let checkConnection: (() => void) | undefined;

    const stopTimers = () => {
        clearTimeout(retryTimer);
        clearTimeout(joinTimer);
        clearInterval(heartbeatTimer);
        clearInterval(wakeTimer);
        retryTimer = undefined;
        checkConnection = undefined;
    };

    /** Stops listening to the current room and closes it, without waiting for the server, which may be unreachable. */
    const abandon = (consented: boolean) => {
        attempt++;
        stopTimers();
        room?.removeAllListeners();
        room?.leave(consented);
        room = null;
    };

    const lose = (error?: unknown) => {
        // Closing without consent tells the server this is a drop.
        abandon(false);

        const delay = Math.min(500 * 2 ** failures++, maxRetryDelay);
        retryTimer = setTimeout(connect, delay);

        onLost(hasJoined, error);
    };

    const connect = () => {
        stopTimers();
        const thisAttempt = ++attempt;
        joinTimer = setTimeout(() => lose(), joinTimeout);

        joinRoom().then((joinedRoom) => {
            // The server doesn't hold the old session for the SDK to resume, so coming back is done by joining again.
            joinedRoom.reconnection.enabled = false;

            if (thisAttempt !== attempt) {
                joinedRoom.leave();
                return;
            }

            room = joinedRoom;
            sessionStorage.setItem(rejoinTokenKey, joinedRoom.reconnectionToken);
            let unanswered = 0;
            const ping = () => joinedRoom.send('ping', { clientSendTime: Date.now() });

            // Anything at all that arrives shows that the connection works.
            const { events } = joinedRoom.connection;
            const receive = events.onmessage;
            events.onmessage = (event) => {
                if (thisAttempt === attempt) {
                    clearInterval(wakeTimer);
                }
                receive?.(event);
            };

            joinedRoom.onMessage('joined', () => {
                clearTimeout(joinTimer);
                failures = 0;
                hasJoined = true;

                heartbeatTimer = setInterval(() => {
                    // Counting pings, rather than time, allows for timers being held up while the page is in the background.
                    if (unanswered >= maxUnansweredPings) {
                        lose();
                        return;
                    }

                    unanswered++;
                    ping();
                }, heartbeatInterval);

                checkConnection = () => {
                    // Any that went unanswered may only have done so because the phone was asleep.
                    unanswered = 0;
                    ping();

                    let silentChecks = 0;
                    wakeTimer = setInterval(() => {
                        // These are counted, rather than waiting once, so that if the phone is slow to wake, there's time between them to deal with whatever has arrived.
                        if (++silentChecks >= maxSilentWakeChecks) {
                            lose();
                        }
                    }, wakeCheckInterval);
                };
            });
            joinedRoom.onMessage('pong', () => unanswered = 0);
            joinedRoom.onLeave((code) => {
                console.log('disconnected from server', code);
                lose();
            });

            onRoom(joinedRoom);
        }).catch((error) => {
            if (thisAttempt === attempt) {
                console.error('join error', error);
                lose(error);
            }
        });
    };

    // Don't sit out a retry delay once there's reason to think it'll work.
    const retryNow = () => {
        if (retryTimer !== undefined && globalThis.document?.visibilityState !== 'hidden') {
            connect();
        }
    };
    // A phone's connection can die without closing while it's asleep, and it'd look live until enough pings had gone unanswered.
    const onVisibilityChange = () => {
        // This starts afresh each time the page is shown, and doesn't carry on while it's hidden, when the phone could fall asleep partway through.
        clearInterval(wakeTimer);

        retryNow();
        if (document.visibilityState !== 'hidden') {
            checkConnection?.();
        }
    };
    globalThis.document?.addEventListener('visibilitychange', onVisibilityChange);
    globalThis.window?.addEventListener('online', retryNow);

    // Not at once, so that leaving straight away, as React has everything do when it's first mounted in development, doesn't leave two connections competing for the same station.
    retryTimer = setTimeout(connect);

    return () => {
        globalThis.document?.removeEventListener('visibilitychange', onVisibilityChange);
        globalThis.window?.removeEventListener('online', retryNow);
        abandon(true);
    };
}
