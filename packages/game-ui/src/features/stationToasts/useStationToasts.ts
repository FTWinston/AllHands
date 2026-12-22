import { useEffect, useRef, useState } from 'react';
import { StationWatcher, type StationToast } from './StationWatcher';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';

/**
 * What to tell the bridge about crew members dropping out of the game and coming back.
 * @param held The stations with someone at them, separated by commas, or null when there's no game underway.
 */
export function useStationToasts(held: string | null): readonly StationToast[] {
    const [toasts, setToasts] = useState<readonly StationToast[]>([]);
    const watcher = useRef<StationWatcher>(null);
    watcher.current ??= new StationWatcher(setToasts);

    useEffect(() => {
        watcher.current?.update(held === null ? null : held.split(',') as CrewRoleName[]);
    }, [held]);

    useEffect(() => () => watcher.current?.reset(), []);

    return toasts;
}
