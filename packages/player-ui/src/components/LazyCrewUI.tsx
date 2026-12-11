import { registerUiContent } from 'common-ui/content/registerUiContent';
import { lazy } from 'react';

let crewUI: ReturnType<typeof importCrewUI> | null = null;

/** The in-game UI and the content it shows, which the lobby doesn't need. */
const importCrewUI = () => Promise.all([
    import('./CrewUI'),
    import('content/content.ui'),
]).then(([{ CrewUI }, { uiContent }]) => {
    registerUiContent(uiContent);
    return { default: CrewUI };
});

/**
 * Start loading the in-game UI, if it isn't already, so it is ready by the time the game starts.
 * It is kept out of the main bundle so the lobby appears sooner.
 */
export const preloadCrewUI = () => crewUI ??= importCrewUI();

export const LazyCrewUI = lazy(preloadCrewUI);
