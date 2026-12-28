// Which edition of the game is being built: the full game, or with DEMO=true, the demo.
// The demo's builds take its content manifests (`content/demo.*.ts`) wherever the code imports the full game's (`content/content.*.ts`),
// so whatever only the full game's list is never bundled. Types still come from the full game's, so it's only type-checked as a whole.
// The builds of the engine and of both UIs all use this, as they have to agree on what there is.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFullOnly } from './content/isFullOnly.shared.ts';

export const isDemo = process.env.DEMO === 'true';

const root = path.dirname(fileURLToPath(import.meta.url));

/** What to import in place of what, for esbuild's `alias` and Vite's `resolve.alias`. */
export const editionAliases = isDemo
    ? Object.fromEntries(['shared', 'engine', 'ui'].map(part => [`content/content.${part}`, path.join(root, 'content', `demo.${part}.ts`)]))
    : {};

/** Whether this edition has the given content file. */
export const isInEdition = file => !isDemo || !isFullOnly(file);

/**
 * Throws if the demo is about to be built into a package's own dist, which `npm run package` would put in the full game's installer.
 * Every build that writes to one checks this for itself, as `npm run build` carries on to the next package after one fails.
 */
export function checkOutput(isOwnDist) {
    if (isDemo && isOwnDist) {
        throw new Error('The demo is built by `npm run build:demo`, into a folder of its own. Unset DEMO to build the full game.');
    }
}

/** Throws if a build of the demo has come across any of the given files that are only for the full game. */
export function checkBundledFiles(files) {
    // Some of Vite's have a query after them, such as how to load an svg.
    const extra = [...files].map(file => file.replace(/\?.*$/, '')).filter(file => !isInEdition(file));
    if (extra.length > 0) {
        throw new Error(`The demo can't have content that's only for the full game:\n${extra.map(file => `  ${file}`).join('\n')}`);
    }
}
