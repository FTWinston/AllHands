// Builds the engine, player-ui and game-ui into profiling/dist, leaving each package's own dist alone.
// Usage: node profiling/build.mjs [--shipped|--demo] [engine] [player-ui] [game-ui], building all of them if none are named.
// For profiling, that's into profiling/dist/current. The dev tools are on, to start in a given encounter, and nothing is minified, so that profiles show real names.
// With --shipped, it's into profiling/dist/shipped, for smoke.mjs, and is just what `npm run build` would have made.
// With --demo, it's into profiling/dist/demo, and is the demo as it's shipped, for smoke.mjs to play and `npm run package:demo` to package.
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { build as buildUi } from 'vite';
import { checkBuiltDemo } from '../packages/game-app/checkDemo.mjs';

const args = process.argv.slice(2);
const demo = args.includes('--demo');
/** Whether it's to be just what players get, rather than for profiling. */
const shipped = demo || args.includes('--shipped');
const names = args.filter(name => !name.startsWith('--'));

// What each part's build goes by (see edition.mjs), whatever it was before.
process.env.DEMO = String(demo);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'profiling', 'dist', demo ? 'demo' : shipped ? 'shipped' : 'current');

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
    const codes = await Promise.all(chosen.map(name => run(fileURLToPath(import.meta.url), [...args.filter(arg => arg.startsWith('--')), name])));
    process.exitCode = codes.every(code => code === 0) ? 0 : 1;
    if (demo && names.length === 0 && process.exitCode === 0) {
        await checkBuiltDemo(dist);
    }
}
