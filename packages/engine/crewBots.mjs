// Builds and runs the crew bots (src/crewBots): `npm run crew-bots -- --help`. See docs/crew-bots.md.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('.', import.meta.url));
// Each run has its own, as one started while another was still building would otherwise find half a file.
const outfile = `${root}dist/crewBots-${process.pid}.cjs`;

// The same bundling as the game's (see build.mjs), into a file of its own, so it never touches the game's build.
await build({
    absWorkingDir: root,
    entryPoints: ['src/crewBots/cli.ts'],
    outfile,
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    sourcemap: true,
    keepNames: true,
    define: { 'process.env.DEV_TOOLS': '"false"' },
    external: ['colyseus', '@colyseus/*', 'express'],
    logLevel: 'warning',
});

// Ctrl+C stops the bots themselves, but this has to stay to clear up after them.
process.on('SIGINT', () => {});
const bots = spawn(process.execPath, ['--enable-source-maps', outfile, ...process.argv.slice(2)], { stdio: 'inherit' });
const [status] = await once(bots, 'exit');
rmSync(outfile, { force: true });
rmSync(`${outfile}.map`, { force: true });
process.exitCode = status ?? 1;
