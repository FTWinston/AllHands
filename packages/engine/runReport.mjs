// Builds and runs the report on logs of runs (src/runLog/report): `npm run run-report -- --help`. See docs/run-logs.md.
import { buildAndRun } from './buildAndRun.mjs';

await buildAndRun('runReport', 'src/runLog/report/cli.ts');
