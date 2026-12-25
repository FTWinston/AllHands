// Builds the engine, player-ui and game-ui into profiling/dist, leaving each package's own dist alone.
// Usage: node profiling/build.mjs [--shipped] [engine] [player-ui] [game-ui], building all of them if none are named.
// For profiling, that's into profiling/dist/current. The dev tools are on, to start in a given encounter, and nothing is minified, so that profiles show real names.
// With --shipped, it's into profiling/dist/shipped, for smoke.mjs, and is just what `npm run build` would have made.
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { build as buildUi } from 'vite';

const args = process.argv.slice(2);
const shipped = args.includes('--shipped');
const names = args.filter(name => name !== '--shipped');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'profiling', 'dist', shipped ? 'shipped' : 'current');

/** Runs a script in a process of its own, returning its exit code. */
const run = (script, scriptArgs, options) => new Promise((resolve) => {
    spawn(process.execPath, [script, ...scriptArgs], { stdio: 'inherit', ...options }).on('exit', code => resolve(code ?? 1));
});

const buildApp = async (name, profilingMode) => {
    await buildUi({
        root: path.join(root, 'packages', name),
        configFile: path.join(root, 'packages', name, 'vite.config.ts'),
        mode: shipped ? 'production' : profilingMode,
        logLevel: 'warn',
        build: { outDir: path.join(dist, 'app', name), emptyOutDir: true, ...!shipped && { minify: false } },
    });
    return 0;
};

process.env.NODE_ENV = 'production';

const parts = {
    'engine': () => run('build.mjs', [path.join(dist, 'engine.cjs')], {
        cwd: path.join(root, 'packages', 'engine'),
        env: { ...process.env, DEV_TOOLS: String(!shipped) },
    }),
    'player-ui': () => buildApp('player-ui', 'production'),
    'game-ui': () => buildApp('game-ui', 'devtools'),
};

if (names.length === 1) {
    process.exitCode = await parts[names[0]]();
} else {
    // Each in a process of its own, as they'd otherwise take turns on this one's thread.
    const chosen = names.length > 0 ? names : Object.keys(parts);
    const codes = await Promise.all(chosen.map(name => run(fileURLToPath(import.meta.url), [...shipped ? ['--shipped'] : [], name])));
    process.exitCode = codes.every(code => code === 0) ? 0 : 1;
}
