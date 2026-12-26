import { appearancesShared } from './appearances/appearances.shared';
import { shipsShared } from './ships/ships.shared';

/** Everything the general module contributes to the shared content. */
export const generalShared = [shipsShared, appearancesShared] as const;
