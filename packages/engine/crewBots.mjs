// Builds and runs the crew bots (src/crewBots): `npm run crew-bots -- --help`. See docs/crew-bots.md.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('.', import.meta.url));

// The same bundling as the game's (see build.mjs), into a file of its own, so it never touches the game's build.
await build({
    absWorkingDir: root,
    entryPoints: ['src/crewBots/cli.ts'],
    outfile: 'dist/crewBots.cjs',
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

const { status } = spawnSync(process.execPath, ['--enable-source-maps', `${root}dist/crewBots.cjs`, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exitCode = status ?? 1;
