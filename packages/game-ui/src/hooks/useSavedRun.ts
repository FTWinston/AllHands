import { useEffect, useState } from 'react';
import type { SavedRunInfo } from 'common-data/types/SavedRunInfo';

/** What the main menu has to continue, or null if there's nothing saved. Checked each time that the menu is gone back to. */
export function useSavedRun(isAtMainMenu: boolean): SavedRunInfo | null {
    const [savedRun, setSavedRun] = useState<SavedRunInfo | null>(null);

    useEffect(() => {
        if (!isAtMainMenu) {
            return;
        }

        let isCurrent = true;
        window.electronAPI.getSavedRun().then(
            found => isCurrent && setSavedRun(found),
            error => console.error('failed to look for a saved run:', error)
        );

        return () => {
            isCurrent = false;
        };
    }, [isAtMainMenu]);

    return savedRun;
}
