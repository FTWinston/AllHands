/** How many times the page reloads itself to fetch the in-game UI, before that's left to the player. */
export const maxReloads = 3;
/** The shortest time between one of those reloads and the next, in milliseconds. */
export const minReloadInterval = 5_000;

/** Kept for the tab, so that it survives the reloads it counts. */
const storageKey = 'all-hands:crew-ui-reloads';

type Reloads = {
    count: number;
    lastTime: number;
};

const getReloads = (): Reloads => JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') ?? { count: 0, lastTime: -Infinity };

/** How long to wait before reloading the page, having failed to fetch the in-game UI, or null if that's been tried enough times without helping. */
export function getReloadDelay(): number | null {
    const { count, lastTime } = getReloads();

    return count < maxReloads
        ? Math.max(0, lastTime + minReloadInterval - Date.now())
        : null;
}

export function reloadForCrewUI() {
    sessionStorage.setItem(storageKey, JSON.stringify({ count: getReloads().count + 1, lastTime: Date.now() } satisfies Reloads));
    window.location.reload();
}

/** For once the in-game UI has been fetched, so that another failure later on is allowed as many reloads. */
export function forgetReloads() {
    sessionStorage.removeItem(storageKey);
}
