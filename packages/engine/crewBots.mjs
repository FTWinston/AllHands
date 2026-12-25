// Builds and runs the crew bots (src/crewBots): `npm run crew-bots -- --help`. See docs/crew-bots.md.
import { buildAndRun } from './buildAndRun.mjs';

await buildAndRun('crewBots', 'src/crewBots/cli.ts');
