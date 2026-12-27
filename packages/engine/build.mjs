// Bundles the engine, and the common-data source it imports, into dist/index.js for game-app to load.
// Type declarations come separately, from tsc -b.
// Given a path, it's written there instead, as profiling/build.mjs does, so as to leave the usual one alone.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { checkBundledFiles, editionAliases, isDemo, isInEdition } from '../../edition.mjs';

const outfile = process.argv[2] ?? 'dist/index.js';

if (isDemo && !process.argv[2]) {
    // Or `npm run package` could put the demo's content in the full game's installer. `npm run build` stops here, before building the UIs.
    throw new Error('The demo is built by `npm run build:demo`, into a folder of its own. Unset DEMO to build the full game.');
}

// Set DEV_TOOLS=true (as build:devtools does, via .env.devtools) to build with the dev tools enabled.
const devTools = process.env.DEV_TOOLS === 'true';

const root = fileURLToPath(new URL('../..', import.meta.url));

/** The commit being built, for logs of runs to say, with a `+` on the end if there are changes on top of it. */
function getCommit() {
    try {
        const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        return git('rev-parse', '--short=12', 'HEAD') + (git('status', '--porcelain', '--', 'content', 'packages') ? '+' : '');
    } catch {
        // Not in a git repository.
        return 'unknown';
    }
}

/** A hash of all this edition's content that affects how the game plays: not its looks, its tests or its notes. */
function getContentHash() {
    const hash = createHash('sha256');
    const files = globSync('content/**/*.{shared,engine}.ts', { cwd: root }).map(file => file.replaceAll(path.sep, '/')).filter(isInEdition).sort();
    for (const file of files) {
        // Line endings depend on where it was checked out.
        hash.update(file).update('\0').update(readFileSync(path.join(root, file), 'utf-8').replaceAll('\r\n', '\n')).update('\0');
    }
    return hash.digest('hex').slice(0, 12);
}

const { metafile } = await build({
    entryPoints: ['src/index.ts'],
    outfile,
    alias: editionAliases,
    bundle: true,
    platform: 'node',
    target: 'node24', // Electron 45's Node version.
    format: 'cjs', // game-app's compiled main.js loads this with require().
    // The demo's would have the whole source of every file it uses, including any parts that were left out of the bundle.
    sourcemap: !isDemo,
    metafile: true,
    keepNames: true,
    // Each file's paths, experimentalDecorators and useDefineForClassFields come from its nearest tsconfig.json,
    // so engine and common-data each resolve their own src/* alias, and Colyseus' @type decorators work.
    define: {
        'process.env.DEV_TOOLS': JSON.stringify(String(devTools)),
        'process.env.BUILD_COMMIT': JSON.stringify(getCommit()),
        'process.env.CONTENT_HASH': JSON.stringify(getContentHash()),
    },
    external: [
        // Provided by the Electron runtime.
        'electron',
        // Left to node_modules: @colyseus/core must share one copy of @colyseus/schema with our state classes,
        // and these packages (and express) have optional and dynamic requires that don't bundle cleanly.
        '@colyseus/*',
        'express',
    ],
    logLevel: 'info',
});

checkBundledFiles(Object.keys(metafile.inputs));
