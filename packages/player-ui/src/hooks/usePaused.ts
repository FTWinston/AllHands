import { createContext, useContext } from 'react';

export type Pause = {
    /** Everything can still be read while the game is paused, but nothing can be done, unless dev tools allow it. */
    canAct: boolean;
    resume: () => void;
};

/** Set while the game is paused. */
export const PauseContext = createContext<Pause | null>(null);

/** Whether the game is paused, so that nothing can be done. */
export const usePaused = () => useContext(PauseContext)?.canAct === false;

/** Resumes the game, if it's paused. */
export const useResume = () => useContext(PauseContext)?.resume;
