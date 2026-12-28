import { shipsShared } from './ships/ships.shared';

/** Everything the general module contributes to the shared content, other than the drawings that nothing uses yet (`appearances/`), which `content.shared.ts` adds for the full game only. */
export const generalShared = [shipsShared] as const;
