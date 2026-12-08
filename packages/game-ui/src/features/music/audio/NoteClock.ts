/** How often the clock ticks, in milliseconds. */
const tickInterval = 25;

/**
 * Ticks every 25 ms from a Web Worker, whose timers aren't slowed down like the page's own when the window is in the background.
 * Falls back to a page timer if a Worker can't start.
 */
export class NoteClock {
    private worker: Worker | null = null;
    private timer: ReturnType<typeof setInterval> | null = null;
    private running = false;

    constructor(private readonly onTick: () => void) {
        try {
            const source = `let timer = null; onmessage = event => { clearInterval(timer); if (event.data) timer = setInterval(() => postMessage(0), ${tickInterval}); };`;
            const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
            this.worker = new Worker(url);
            URL.revokeObjectURL(url);
            this.worker.onmessage = () => this.onTick();
            this.worker.onerror = () => {
                this.worker = null;
                if (this.running) {
                    this.startTimer();
                }
            };
        } catch {
            this.worker = null;
        }
    }

    /** Whether it's ticking from a Worker, rather than the page's timer. */
    get usesWorker() {
        return this.worker !== null;
    }

    start() {
        this.running = true;
        if (this.worker) {
            this.worker.postMessage(1);
        } else {
            this.startTimer();
        }
    }

    stop() {
        this.running = false;
        this.worker?.postMessage(0);
        if (this.timer !== null) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    dispose() {
        this.stop();
        this.worker?.terminate();
        this.worker = null;
    }

    private startTimer() {
        if (this.timer === null) {
            this.timer = setInterval(this.onTick, tickInterval);
        }
    }
}
