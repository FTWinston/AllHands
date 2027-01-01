import type { Campaign } from '../campaign/Campaign';
import type { CampaignProgress } from '../campaign/CampaignProgress';

const listenerId = 'savedRun';

/** What to do with the saved run. */
export interface SavedRunKeeper {
    save(progress: CampaignProgress): void;
    /** The run is over, so there's nothing to go back to. */
    clear(): void;
}

/**
 * Has a run saved as each encounter starts and ends, until it's won or lost.
 * A run that's lost before it reaches the first sector was never saved, so whatever was saved before it is left alone.
 * Once dev tools start an encounter, it's no longer a run worth keeping, so whatever was saved before then is left alone.
 * If saving fails, the game carries on.
 */
export function keepRunSaved(campaign: Campaign, { save, clear }: SavedRunKeeper) {
    const attempt = (action: () => void) => {
        try {
            action();
        } catch (error) {
            console.error('[saved run] Could not update the saved run:', error);
        }
    };

    campaign.progressed.addListener(listenerId, progress => attempt(() => save(progress)));
    campaign.happened.addListener(listenerId, (event) => {
        if (event.type === 'encounterStarted' && event.standalone) {
            campaign.progressed.removeListener(listenerId);
            campaign.happened.removeListener(listenerId);
        } else if (event.type === 'ended' && campaign.sectorNumber > 0) {
            attempt(clear);
        }
    });
}
