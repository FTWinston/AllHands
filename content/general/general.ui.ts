import { appearancesUi } from './appearances/appearances.ui';
import { effectsUi } from './effects/effects.ui';
import { musicUi } from './music/music.ui';
import { shipsUi } from './ships/ships.ui';

/** Everything the general module contributes to the UI content. */
export const generalUi = [effectsUi, shipsUi, appearancesUi, musicUi] as const;
