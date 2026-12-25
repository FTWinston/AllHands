import { createStoredToggle } from 'common-ui/utils/storedToggle';

/** Until someone chooses for themselves, this follows the phone's setting for reducing motion, as it is when the game loads. */
const damageInterference = createStoredToggle('allhands.damageInterference', !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/** Whether a damaged station's screen flickers with interference, and flashes brightly when it's hit. Remembered between sessions. */
export const useDamageInterference = damageInterference.useValue;

export const setDamageInterference = damageInterference.set;

export const isDamageInterferenceOn = damageInterference.get;

export const toggleDamageInterference = damageInterference.toggle;
