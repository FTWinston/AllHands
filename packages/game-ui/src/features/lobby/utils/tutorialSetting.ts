import { createStoredToggle } from 'common-ui/utils/storedToggle';

const startsWithTutorial = createStoredToggle('allhands.shakedownCruise', true);

/**
 * Whether games set up on this device were last to start with the tutorial. Remembered between sessions.
 * Only someone choosing changes it: playing the tutorial doesn't, as the next game might be with other people, or in other roles.
 */
export const getStartsWithTutorial = startsWithTutorial.get;

export const rememberStartsWithTutorial = startsWithTutorial.set;
