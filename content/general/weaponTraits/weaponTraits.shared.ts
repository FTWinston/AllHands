import { defineSharedContent } from 'common-data/content/SharedContent';
import { cards } from './cards/weaponTraitsCards.shared';
import { effects } from './effects/weaponTraitsEffects.shared';

export { glitchDamage } from './cards/weaponTraitsCards.shared';
export { irradiatedDuration, irradiatedInterval, hackedDuration, sappedDuration, suppressedDuration } from './effects/weaponTraitsEffects.shared';

/** What weapon traits leave behind on the system a shot lands on: the effects, and the Glitch cards. */
export const weaponTraitsShared = defineSharedContent({ cards, effects });
