import { createStoredToggle } from 'common-ui/utils/storedToggle';

/** Until someone chooses for themselves, this is off if the operating system is set to reduce motion, as it moves the whole view. */
const autoZoom = createStoredToggle('allhands.autoZoom', !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/** Whether the viewscreen shifts and zooms out to show everything that's going on, rather than staying centered on our own ship. Remembered between sessions. */
export const useAutoZoom = autoZoom.useValue;

export const setAutoZoom = autoZoom.set;

export const toggleAutoZoom = autoZoom.toggle;
