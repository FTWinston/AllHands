import { generalUi } from './general/general.ui';
import { sector1UiContent } from './sectors/sector1/sector.ui';
import { engineerUi } from './systems/engineer/engineer.ui';
import { helmUi } from './systems/helm/helm.ui';
import { hullUi } from './systems/hull/hull.ui';
import { reactorUi } from './systems/reactor/reactor.ui';
import { deflectorsUi } from './systems/science/deflectors/deflectors.ui';
import { scienceUi } from './systems/science/science.ui';
import { tacticalUi } from './systems/tactical/tactical.ui';
import { weaponTraitsUi } from './systems/tactical/weaponTraits/weaponTraits.ui';

/**
 * What content gives the clients in the demo, which is all in the full game too: `content.ui.ts` adds the rest.
 * A demo build uses this in place of that (see `edition.mjs`), so it has the same name in both.
 */
export const uiContent = [
    reactorUi,
    hullUi,
    helmUi,
    tacticalUi,
    weaponTraitsUi,
    scienceUi,
    deflectorsUi,
    engineerUi,
    ...generalUi,
    ...sector1UiContent,
] as const;
