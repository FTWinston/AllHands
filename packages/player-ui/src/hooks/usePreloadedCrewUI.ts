import { useEffect, useState } from 'react';
import { preloadCrewUI } from '../components/LazyCrewUI';
import { forgetReloads, getReloadDelay, reloadForCrewUI } from '../utils/crewUIReloads';

/**
 * Fetches the in-game UI while the lobby is showing. If that fails, such as from a moment of bad Wi-Fi, it reloads the page, rather than nobody finding out until the game starts.
 * Only importing it again wouldn't do, as Vite doesn't fetch a stylesheet again after it has failed, so it could be shown without its styles.
 * @param isConnected Whether the game server can be reached, as a reload could otherwise leave the browser's own error page instead of ours.
 */
export function usePreloadedCrewUI(isConnected: boolean) {
    const [hasFailed, setFailed] = useState(false);

    useEffect(() => {
        preloadCrewUI().then(forgetReloads, (error) => {
            console.error('failed to fetch the in-game UI', error);
            setFailed(true);
        });
    }, []);

    useEffect(() => {
        const delay = hasFailed && isConnected ? getReloadDelay() : null;
        if (delay === null) {
            return;
        }

        const timer = setTimeout(reloadForCrewUI, delay);
        return () => clearTimeout(timer);
    }, [hasFailed, isConnected]);
}
