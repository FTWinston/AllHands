import { generalShared } from './general/general.shared';
import { sector1SharedContent } from './sectors/sector1/sector.shared';
import { engineerShared } from './systems/engineer/engineer.shared';
import { helmShared } from './systems/helm/helm.shared';
import { hullShared } from './systems/hull/hull.shared';
import { reactorShared } from './systems/reactor/reactor.shared';
import { deflectorsShared } from './systems/science/deflectors/deflectors.shared';
import { scienceShared } from './systems/science/science.shared';
import { tacticalShared } from './systems/tactical/tactical.shared';
import { weaponTraitsShared } from './systems/tactical/weaponTraits/weaponTraits.shared';

/**
 * The cards, status effects and ship drawings that are in the demo, which are all in the full game too: `content.shared.ts` adds the rest.
 * A demo build uses this in place of that (see `edition.mjs`), so it has the same name in both.
 */
export const sharedContent = [
    reactorShared,
    hullShared,
    helmShared,
    tacticalShared,
    weaponTraitsShared,
    scienceShared,
    deflectorsShared,
    engineerShared,
    ...generalShared,
    ...sector1SharedContent,
] as const;
