import { ITimeProvider } from 'common-data/features/space/types/ITimeProvider';
import type { ClientRoom } from '../types/ClientRoom';

type PongMessage = {
    clientSendTime: number;
    serverTime: number;
    timeScale: number;
    /** Set while the server has frozen the game, so its clock isn't advancing whatever the time scale says. */
    paused?: boolean;
};

/** How far out the server's time can seem, in milliseconds, beyond what a reply's journey accounts for. Its clock only moves on when it ticks. */
const serverTimeTolerance = 250;

/**
 * Provide access to a predicted server clock, from on the client, in a Colyseus multiplayer environment.
 */
export class TimeSynchronizer implements ITimeProvider {
    private room: ClientRoom;
    private stopped = false;
    private readonly localEpoch: number = Date.now();

    /** The current time scale, used to map local wall-clock to server game time. */
    private timeScale: number = 1;

    /** The current offset, paired with timeScale to map local wall-clock to server game time. */
    private offset: number = 0;

    /** The "actual" time scale, which we lerp towards. */
    private targetTimeScale: number = 1;

    /** The "actual" offset, which we lerp towards. */
    private targetOffset: number = 0;

    /** Whether the server has said what time it is yet. */
    private hasSynced = false;

    private pingTimerId: number | null = null;
    private smoothingTimerId: number | null = null;
    private pingHistory: { offset: number; roundTripTime: number }[] = [];

    constructor(room: ClientRoom) {
        this.room = room;

        // Listen for pongs, which are the server's response to the pings this class sends.
        this.room.onMessage<PongMessage>('pong', (message) => {
            this.processPong(message);
        });

        // The server says when the time scale changes or the game is paused or resumed, rather than leaving clients to find out at the next ping.
        this.room.onMessage('timeScale', () => {
            this.sendPing();
        });
    }

    public async start() {
        // To start with, do 5 pings in quick succession, so we can take an average of the quickest.
        for (let i = 0; i < 5; i++) {
            this.sendPing();
            await new Promise(r => setTimeout(r, 100)); // Tiny delay prevents packet merging
        }

        // Stopped while those were being sent, so there's nothing to keep up.
        if (this.stopped) {
            return;
        }

        // Start ping timer, adapting to changes in latency every 30 seconds.
        this.pingTimerId = setInterval(() => this.sendPing(), 3000) as unknown as number;

        // Start offset change smoothing timer, updating 10 times per second.
        this.smoothingTimerId = setInterval(() => this.updateSync(), 100) as unknown as number;
    }

    private updateSync() {
        // Smoothly drift the actual offset towards the calculated target.
        const offsetDiff = this.targetOffset - this.offset;

        // If the drift is massive (startup), snap to it.
        if (Math.abs(offsetDiff) > 500) {
            this.offset = this.targetOffset;
        } else {
            // Lerp for smoothness: one percent of the difference at a time.
            this.offset += offsetDiff * 0.01;
        }

        // Smoothly drift to any new time scale.
        const scaleDiff = this.targetTimeScale - this.timeScale;
        if (Math.abs(scaleDiff) > 0.25) {
            this.timeScale = this.targetTimeScale;
        } else {
            this.timeScale += scaleDiff * 0.1;
        }
    }

    /**
     * Stops the background sync. Call this when leaving the room.
     */
    public stop() {
        this.stopped = true;

        if (this.pingTimerId) {
            clearInterval(this.pingTimerId);
            this.pingTimerId = null;
        }

        if (this.smoothingTimerId) {
            clearInterval(this.smoothingTimerId);
            this.smoothingTimerId = null;
        }
    }

    public getServerTime(): number {
        return this.getScaledWallClock(Date.now()) + this.offset;
    }

    private getScaledWallClock(clientTime: number) {
        return this.localEpoch + (clientTime - this.localEpoch) * this.timeScale;
    }

    private sendPing() {
        // Send the current client time so we can calculate exact RTT later
        this.room.send('ping', { clientSendTime: Date.now() });
    }

    private processPong(message: PongMessage) {
        const now = Date.now();
        const sentTime = message.clientSendTime;
        const serverTime = message.serverTime;
        const timeScale = message.paused ? 0 : message.timeScale;

        // 1. If the time scale changed, re-anchor offsets to maintain time continuity
        //    and clear the ping history (old offsets were calculated with a different scale).
        if (timeScale !== this.targetTimeScale) {
            const wallElapsed = now - this.localEpoch;
            const scaleDelta = this.targetTimeScale - timeScale;

            // Re-anchor so that predicted server time stays the same:
            // oldScale * elapsed + oldOffset = newScale * elapsed + newOffset
            this.targetOffset += scaleDelta * wallElapsed;
            this.offset += (this.timeScale - timeScale) * wallElapsed;
            this.timeScale = timeScale;
            this.targetTimeScale = timeScale;

            this.pingHistory.length = 0;
        }

        // 2. Calculate Round Trip Time (RTT)
        const rtt = now - sentTime;

        // 3. One-way latency (Symmetric assumption)
        const latency = rtt / 2;

        // 4. Calculate offset in y = m*x + b, where x is local wall-clock and y is server game time.
        // If ServerTime is 1000, and it took 10ms (5ms one way) to get here:
        // The server was at 1000 when my wall clock was approximately (sentTime + 5ms).
        const estimatedWallClockAtServerSample = sentTime + latency;
        const offset = serverTime - this.getScaledWallClock(estimatedWallClockAtServerSample);

        // A reply's time can only be out by as long as its journey took one way. If it's further out than that, then the server's clock has been held back,
        // such as by the computer it's on having been asleep, so earlier pings no longer say anything about it.
        if (this.hasSynced && Math.abs(offset - this.targetOffset) > latency + serverTimeTolerance) {
            this.pingHistory.length = 0;
        }

        // 5. Add to history, removing the oldest record if we have more than 5.
        this.pingHistory.push({ offset, roundTripTime: rtt });
        if (this.pingHistory.length > 5) {
            this.pingHistory.shift();
        }

        // 6. Calculate Target
        this.targetOffset = this.calculateOffset();

        // Until now it was only a guess, which is well out when joining a game that's been paused, so there's nothing to drift from.
        if (!this.hasSynced) {
            this.hasSynced = true;
            this.offset = this.targetOffset;
        }
    }

    /**
     * The average offset from whichever half of the recent pings were quickest.
     * A slow one was most likely held up on its way there or its way back, rather than on both, so its offset is out by up to half the time it took.
     * More than one is used as they're all a little out: the server's clock only moves on when it ticks.
     */
    private calculateOffset(): number {
        const quickest = [...this.pingHistory]
            .sort((a, b) => a.roundTripTime - b.roundTripTime)
            .slice(0, Math.ceil(this.pingHistory.length / 2));

        return quickest.reduce((total, { offset }) => total + offset, 0) / quickest.length;
    }
}
