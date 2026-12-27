// Checks that a packaged demo has nothing in it that only the full game should: `npm run package:demo` does this before making an installer.
// The build has already checked which of our files are bundled (see edition.mjs), so this is for whatever else could give something away:
// source maps, build leftovers, and code outside content/ that names a later sector or anything in it.
// By itself: node packages/game-app/checkDemo.mjs <folder of the packaged app>
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../..', import.meta.url));

/**
 * What only the full game's sectors, encounters, ship designs and ship drawings are called.
 * Not cards or status effects, as code outside content/ can have a rule for one without it being in the game: the build checks that they aren't.
 */
async function getFullOnlyNames() {
    const outfile = path.join(root, 'profiling', 'dist', `full-only-names-${process.pid}.cjs`);
    mkdirSync(path.dirname(outfile), { recursive: true });
    try {
        await build({
            stdin: {
                contents: `
                    import { engineContent } from 'content/content.engine';
                    import { sharedContent } from 'content/content.shared';
                    import { engineContent as demoEngineContent } from 'content/demo.engine';
                    import { sharedContent as demoSharedContent } from 'content/demo.shared';
                    const engine = engineContent.filter(content => !demoEngineContent.includes(content));
                    const shared = sharedContent.filter(content => !demoSharedContent.includes(content));
                    export const names = [
                        ...engine.flatMap(({ sectors, encounters, designs }) => [...sectors, ...encounters].map(({ id }) => id).concat(Object.keys(designs))),
                        ...shared.flatMap(({ appearances }) => Object.keys(appearances)),
                    ];
                `,
                resolveDir: path.join(root, 'packages', 'engine', 'src'),
            },
            outfile,
            bundle: true,
            platform: 'node',
            format: 'cjs',
            tsconfig: path.join(root, 'packages', 'engine', 'tsconfig.json'),
            external: ['@colyseus/*', 'express'],
            logLevel: 'warning',
        });
        return createRequire(import.meta.url)(outfile).names;
    } finally {
        rmSync(outfile, { force: true });
    }
}

/** The path of every file in an asar's own list of them, which is the JSON that it starts with, after its length. */
function listAsar(asar) {
    const list = (files, folder) => Object.entries(files).flatMap(([name, entry]) => entry.files ? list(entry.files, `${folder}${name}/`) : [`${folder}${name}`]);
    return list(JSON.parse(asar.toString('utf8', 16, 16 + asar.readUInt32LE(12))).files, '');
}

/** Throws if there's anything in the packaged app that only the full game should have. */
export async function checkDemo(appFolder) {
    const names = await getFullOnlyNames();
    if (!names.includes('sector2')) {
        throw new Error('Couldn\'t tell what is only in the full game');
    }
    // As a string, or as the key of an object, however it's been minified.
    const named = new RegExp(`(["'\`])(${names.join('|')})\\1|[{,]\\s*(${names.join('|')}):`, 'g');

    const files = readdirSync(appFolder, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => path.join(entry.parentPath, entry.name));
    const asars = files.filter(file => path.basename(file) === 'app.asar');
    // The same place in every system's app, other than what it's inside.
    const screens = files.filter(file => /[\\/]resources[\\/]app[\\/](game|player)-ui[\\/]/i.test(file));
    if (asars.length !== 1 || !['game-ui', 'player-ui'].every(name => screens.some(file => file.includes(name)))) {
        throw new Error(`There isn't a whole app in ${appFolder}`);
    }

    const problems = [];
    const checkPath = (file) => {
        if (/\.(map|tsbuildinfo|tsx?)$/.test(file)) {
            problems.push(`${file} should have been left out`);
        }
    };
    const checkText = (file, text) => {
        const found = new Set([...text.matchAll(named)].map(([, , string, key]) => string ?? key));
        if (found.size > 0) {
            problems.push(`${file} names what only the full game has: ${[...found].join(', ')}`);
        }
    };

    for (const file of screens) {
        checkPath(path.relative(appFolder, file));
        if (/\.(js|css|html|json|svg)$/.test(file)) {
            checkText(path.relative(appFolder, file), readFileSync(file, 'utf8'));
        }
    }

    const asar = readFileSync(asars[0]);
    const packed = listAsar(asar);
    const engine = packed.filter(file => file.startsWith('node_modules/engine/'));
    if (!engine.includes('node_modules/engine/dist/index.js')) {
        problems.push('The engine is missing');
    }
    // Other packages have source maps of their own, which say nothing about the game.
    [...engine, ...packed.filter(file => !file.startsWith('node_modules/'))].forEach(checkPath);
    checkText('app.asar', asar.toString('latin1'));

    if (problems.length > 0) {
        throw new Error(`The demo has things in it that it shouldn't:\n${problems.map(problem => `  ${problem}`).join('\n')}`);
    }
    console.log(`  • checked the demo for ${names.length} things that only the full game has, in ${packed.length + screens.length} files`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await checkDemo(path.resolve(process.argv[2]));
}
