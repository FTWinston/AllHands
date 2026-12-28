import { generalEngine } from './general/general.engine';
import { sector1EngineContent } from './sectors/sector1/sector.engine';
import { engineerEngine } from './systems/engineer/engineer.engine';
import { helmEngine } from './systems/helm/helm.engine';
import { hullEngine } from './systems/hull/hull.engine';
import { reactorEngine } from './systems/reactor/reactor.engine';
import { deflectorsEngine } from './systems/science/deflectors/deflectors.engine';
import { scienceEngine } from './systems/science/science.engine';
import { tacticalEngine } from './systems/tactical/tactical.engine';
import { weaponTraitsEngine } from './systems/tactical/weaponTraits/weaponTraits.engine';

/**
 * What content gives the engine in the demo, which is all in the full game too: `content.engine.ts` adds the rest.
 * A demo build uses this in place of that (see `edition.mjs`), so it has the same name in both. A game is won at the end of the last sector, so the demo's ends after its only one.
 */
export const engineContent = [
    reactorEngine,
    hullEngine,
    helmEngine,
    tacticalEngine,
    weaponTraitsEngine,
    scienceEngine,
    deflectorsEngine,
    engineerEngine,
    ...generalEngine,
    ...sector1EngineContent,
] as const;
