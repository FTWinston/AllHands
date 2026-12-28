import { sharedContent as demoSharedContent } from './demo.shared';
import { appearancesShared } from './general/appearances/appearances.shared';
import { sector2SharedContent } from './sectors/sector2/sector.shared';
import { sector3SharedContent } from './sectors/sector3/sector.shared';

/**
 * Every content folder's cards and status effects, which common-data puts together as `cardDefinitions` and `systemEffectDefinitions`:
 * the demo's, and what only the full game has.
 * Each must also be given its behaviour in `content.engine.ts`, and its look in `content.ui.ts` (or for the demo's, in `demo.engine.ts` and `demo.ui.ts`).
 */
export const sharedContent = [
    ...demoSharedContent,
    appearancesShared,
    ...sector2SharedContent,
    ...sector3SharedContent,
] as const;
