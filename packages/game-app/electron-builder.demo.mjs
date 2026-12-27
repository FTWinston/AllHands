// Packages the demo, from what `npm run build:demo` left in profiling/dist/demo. Everything else is as it is for the full game, whose settings are in package.json.
import { cpSync, readFileSync } from 'node:fs';
import { checkDemo } from './checkDemo.mjs';

const { build } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
/** What only a Mac's app leaves out. As a list of its own, electron-builder takes it to mean everything in this folder but that, source and all, so it's added to the main one instead. */
const { files: macFiles, ...mac } = build.mac;
const demo = '../../profiling/dist/demo';
/** Has only the engine, under the name that the app looks for, as only whole folders can be put somewhere else in the app. */
const engineFolder = `${demo}/engine`;

export default {
    ...build,
    // Its own app, which can be installed beside the full game: each of these is what one system or another tells apps apart by.
    appId: `${build.appId}.demo`,
    productName: `${build.productName} Demo`,
    extraMetadata: {
        // The folder it's installed to on Windows.
        name: 'all-hands-demo',
        // The folder that its settings and run logs are in.
        productName: `${build.productName} Demo`,
    },
    directories: { ...build.directories, output: `${build.directories.output}/demo` },
    files: [
        ...build.files,
        // A Mac's app can only be packaged on one.
        ...process.platform === 'darwin' ? macFiles : [],
        // The full game's engine, if that has been built.
        '!node_modules/engine/dist/**/*',
        { from: engineFolder, to: 'node_modules/engine/dist' },
    ],
    mac,
    extraResources: ['game-ui', 'player-ui'].map(name => ({ from: `${demo}/app/${name}`, to: `app/${name}` })),
    beforePack: () => cpSync(new URL(`${demo}/engine.cjs`, import.meta.url), new URL(`${engineFolder}/index.js`, import.meta.url)),
    // Before it's signed or made into an installer, so there's never an installer with anything in it that shouldn't be.
    afterPack: ({ appOutDir }) => checkDemo(appOutDir),
};
