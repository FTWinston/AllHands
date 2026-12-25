export type Resolution = {
    width: number;
    height: number;
};

/** What the Resolution setting has to show. The app looks after this, as it's what can change the display. */
export type ResolutionState = {
    /** What the display has when the game isn't changing it. */
    desktop: Resolution;
    /** Every resolution to choose from, from the highest, which is always the desktop's. */
    available: Resolution[];
    /** The one chosen, or null for whatever the desktop has. */
    chosen: Resolution | null;
    /** The one being tried, if there is one, and when that ends if the player doesn't say to keep it. */
    trial: { resolution: Resolution; endsAt: number } | null;
    /** The display is only ever changed while the game fills it. */
    isFullscreen: boolean;
};

/** What the app lets the viewscreen do about its display's resolution. */
export type ResolutionControls = {
    /** Null if it can't be changed on this computer. */
    getState: () => Promise<ResolutionState | null>;
    /** Calls a function with every change, until the one that this returns is called. */
    onState: (listener: (state: ResolutionState) => void) => () => void;
    /** Changes to a resolution to see how it looks, going back after a while unless it's kept. Whether the display could use it. */
    try: (resolution: Resolution) => Promise<boolean>;
    keep: () => Promise<void>;
    undo: () => Promise<void>;
};
