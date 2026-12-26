import { appearancesUi } from './appearances/appearances.ui';
import { shipsUi } from './ships/ships.ui';

/** Everything the general module contributes to the UI content. */
export const generalUi = [shipsUi, appearancesUi] as const;
