import { useTimeProvider } from 'common-ui/hooks/useTimeProvider';
import { onSharedTick } from 'common-ui/utils/sharedTicker';
import { useEffect, useState } from 'react';

/** How many seconds are left until the given game time, rounded up, or 0 once it has passed. Only renders again when that changes. */
export function useSecondsUntil(endTime: number): number {
    const timeProvider = useTimeProvider();
    const getSecondsLeft = () => Math.max(0, Math.ceil((endTime - timeProvider.getServerTime()) / 1000));
    const [, setSecondsLeft] = useState(getSecondsLeft);

    useEffect(() => {
        if (endTime <= 0) {
            return;
        }

        // The game's clock is read each time, as it can pause, change speed or be corrected at any moment.
        return onSharedTick(() => setSecondsLeft(Math.max(0, Math.ceil((endTime - timeProvider.getServerTime()) / 1000))));
    }, [endTime, timeProvider]);

    // Worked out afresh, as what was last set may be for another time.
    return getSecondsLeft();
}
