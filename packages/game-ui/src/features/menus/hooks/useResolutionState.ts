import { useEffect, useState } from 'react';
import type { ResolutionControls, ResolutionState } from 'common-data/types/ResolutionState';

/** What the Resolution setting has to show, or null if there's nothing to choose between on this computer. */
export function useResolutionState(controls: ResolutionControls | undefined) {
    const [state, setState] = useState<ResolutionState | null>(null);

    useEffect(() => {
        if (!controls) {
            return;
        }

        const stop = controls.onState(setState);
        // Anything it's been told in the meantime is newer than this.
        controls.getState().then(initial => setState(current => current ?? initial));

        return stop;
    }, [controls]);

    return state && state.available.length > 1 ? state : null;
}
