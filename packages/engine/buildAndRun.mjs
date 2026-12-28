// Builds and runs one of the engine's command line tools.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { editionAliases } from '../../edition.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * Runs the tool with the given entry point, passing on this process's arguments. The name only tells its temporary files apart.
 */
export async function buildAndRun(name, entryPoint) {
    // Each run has its own, as one started while another was still building would otherwise find half a file.
    const outfile = `${root}dist/${name}-${process.pid}.cjs`;

    // The same bundling as the game's (see build.mjs), into a file of its own, so it never touches the game's build.
    await build({
        absWorkingDir: root,
        entryPoints: [entryPoint],
        outfile,
        bundle: true,
        platform: 'node',
        target: 'node24',
        format: 'cjs',
        sourcemap: true,
        keepNames: true,
        alias: editionAliases,
        define: { 'process.env.DEV_TOOLS': '"false"' },
        external: ['@colyseus/*', 'express'],
        logLevel: 'warning',
    });

    // Ctrl+C stops the tool itself, but this has to stay to clear up after them.
    process.on('SIGINT', () => {});
    const tool = spawn(process.execPath, ['--enable-source-maps', outfile, ...process.argv.slice(2)], { stdio: 'inherit' });
    const [status] = await once(tool, 'exit');
    rmSync(outfile, { force: true });
    rmSync(`${outfile}.map`, { force: true });
    process.exitCode = status ?? 1;
}
