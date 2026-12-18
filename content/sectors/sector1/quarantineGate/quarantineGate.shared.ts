import { defineSharedContent } from 'common-data/content/SharedContent';
import { cards } from './cards/quarantineGateCards.shared';
import { effects } from './effects/quarantineGateEffects.shared';
import { appearances } from './ships/quarantineGateShips.shared';

export { gatePulseDuration, keyPowerDuration, keyPowerGain, keyTurnedDuration } from './effects/quarantineGateEffects.shared';

export const quarantineGateShared = defineSharedContent({ cards, effects, appearances });
