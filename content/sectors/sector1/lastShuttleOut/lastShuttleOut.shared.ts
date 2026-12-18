import { defineSharedContent } from 'common-data/content/SharedContent';
import { cards } from './cards/lastShuttleOutCards.shared';
import { appearances } from './ships/lastShuttleOutShips.shared';

export const lastShuttleOutShared = defineSharedContent({ cards, appearances });
