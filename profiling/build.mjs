// Builds the engine, player-ui and game-ui for profiling, into profiling/dist/current, leaving each package's own dist alone.
// Usage: node profiling/build.mjs [engine] [player-ui] [game-ui], building all of them if none are named.
// The dev tools are on, to start in a given encounter, and nothing is minified, so that profiles show real names.
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { build as buildEngine } from 'esbuild';
import { build as buildUi } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'profiling', 'dist', 'current');

const buildApp = (name, mode) => buildUi({
    root: path.join(root, 'packages', name),
    configFile: path.join(root, 'packages', name, 'vite.config.ts'),
    mode,
    logLevel: 'warn',
    build: { outDir: path.join(dist, 'app', name), emptyOutDir: true, minify: false },
});

process.env.NODE_ENV = 'production';

const parts = {
    'engine': () => buildEngine({
        absWorkingDir: path.join(root, 'packages', 'engine'),
        entryPoints: ['src/index.ts'],
        outfile: path.join(dist, 'engine.cjs'),
        bundle: true,
        platform: 'node',
        target: 'node22',
        format: 'cjs',
        sourcemap: true,
        keepNames: true,
        define: { 'process.env.DEV_TOOLS': '"true"' },
        external: ['electron', 'colyseus', '@colyseus/*', 'express'],
        logLevel: 'warning',
    }),
    'player-ui': () => buildApp('player-ui', 'production'),
    'game-ui': () => buildApp('game-ui', 'devtools'),
};

const names = process.argv.slice(2);

if (names.length === 1) {
    await parts[names[0]]();
} else {
    // Each in a process of its own, as they'd otherwise take turns on this one's thread.
    const chosen = names.length > 0 ? names : Object.keys(parts);
    const codes = await Promise.all(chosen.map(name => new Promise((resolve) => {
        spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('exit', resolve);
    })));
    process.exitCode = codes.every(code => code === 0) ? 0 : 1;
}
