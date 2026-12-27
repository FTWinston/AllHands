/** What a run was for, so that runs of different kinds aren't counted together: while developing, a test game with people, or a real one. */
export type RunSource = 'dev' | 'test' | 'real';

/** Where to keep a log of each run, for tuning the game's balance (see docs/run-logs.md). */
export type RunLogConfig = {
    directory: string;
    source: RunSource;
};

export type ServerConfig = {
    ipAddress: string;
    httpPort: number;
    pingInterval: number;
    simulateLatencyMs: number;
    tickRate: number;
    patchRate: number;
    multiship: boolean;
    timeScale: number;
    /** Left out or null, no logs are kept. */
    runLogs?: RunLogConfig | null;
    /** Where a single-crew game is saved, between encounters. Left out or null, it isn't. */
    savedRunFile?: string | null;
    /** Carry on with the game that's saved there, if there is one, rather than starting afresh. */
    continueRun?: boolean;
    /**
     * Dev tools only: once every role is claimed, start straight away (without the countdown) in this encounter, in place of the first sector's intro.
     * An encounter id, optionally followed by `:elite`, or for the card range, by `:` and the card to start on, e.g. `cardRange:laserCannon`.
     * Set from the `DEV_START` environment variable.
     */
    devStart?: string;
};
