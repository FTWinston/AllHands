import { shipsUi } from './ships/ships.ui';

/** Everything the general module contributes to the UI content, other than the drawings that nothing uses yet (`appearances/`), which `content.ui.ts` adds for the full game only. */
export const generalUi = [shipsUi] as const;
