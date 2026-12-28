import { engineContent as demoEngineContent } from './demo.engine';
import { sector2EngineContent } from './sectors/sector2/sector.engine';
import { sector3EngineContent } from './sectors/sector3/sector.engine';

/**
 * Everything content gives the engine: how cards and status effects behave, and the ship designs, encounters and sectors, with the sectors in the order they're played.
 * That's what the demo has, and what only the full game does.
 * The engine registers all of it when it starts (see `registerEngineContent`). Nothing else in the engine imports a content folder,
 * so leaving something out of this list leaves its code out of the build.
 */
export const engineContent = [
    ...demoEngineContent,
    ...sector2EngineContent,
    ...sector3EngineContent,
] as const;
