import { useEffect } from 'react';

import type { ServerType } from './useServerConnection';
import type { ServerAddress } from 'common-data/types/ServerAddress';

const storageKey = 'all-hands:live-reload';

interface GameToRejoin {
    serverType: ServerType;
    serverAddress: ServerAddress | undefined;
    allowMultipleCrews: boolean;
    continueRun: boolean;
}

function useRejoin(
    serverType: ServerType | undefined,
    serverAddress: ServerAddress | undefined,
    allowMultipleCrews: boolean,
    continueRun: boolean,
    rejoin: (game: GameToRejoin) => void
) {
    useEffect(() => {
        const storeGame = () => {
            if (serverType) {
                const game: GameToRejoin = { serverType, serverAddress, allowMultipleCrews, continueRun };
                sessionStorage.setItem(storageKey, JSON.stringify(game));
            }
        };

        import.meta.hot?.on('vite:beforeFullReload', storeGame);
        return () => import.meta.hot?.off('vite:beforeFullReload', storeGame);
    }, [serverType, serverAddress, allowMultipleCrews, continueRun]);

    useEffect(() => {
        const game = sessionStorage.getItem(storageKey);
        if (game) {
            sessionStorage.removeItem(storageKey);
            rejoin(JSON.parse(game));
        }
    // Only when the page loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
}

/**
 * `npm run dev:live` reloads the page for changes to the code that can't be shown any other way.
 * This then goes back to the game that was on it, rather than staying at the main menu. It does nothing in a build.
 */
export const useRejoinAfterLiveReload: typeof useRejoin = import.meta.hot ? useRejoin : () => {};
