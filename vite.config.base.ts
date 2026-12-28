import { Plugin, PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import viteTsConfigPaths from 'vite-tsconfig-paths';
import svgr from 'vite-plugin-svgr';
import path from 'path';
import { checkBundledFiles, checkOutput, editionAliases, isDemo } from './edition.mjs';

/**
 * Our svgs are parsed into React components, but were still being emitted to the dist folder without this.
 */
export const preventSVGEmit: () => PluginOption = () => ({
    name: 'Prevent SVG emit',
    generateBundle(_opts, bundle) {
        for (const key in bundle) {
            if (key.endsWith('.svg')) {
                delete bundle[key];
            }
        }
    },
});

/** Fails a build of the demo that has anything only the full game should, or that would replace the full game's. */
const checkEdition: () => PluginOption = () => ({
    name: 'Check edition',
    apply: 'build',
    configResolved({ root, build }) {
        checkOutput(path.resolve(root, build.outDir) === path.resolve(root, 'dist'));
    },
    generateBundle() {
        checkBundledFiles(this.getModuleIds());
    },
});

// Base configuration shared by all packages
export const baseViteConfig = {
    define: {
        // Only for `DemoContext`, which is what everything else should use.
        'import.meta.env.DEMO': JSON.stringify(isDemo),
    },

    build: {
        // The demo's would have the whole source of every file it uses, including any parts that were left out of the bundle.
        sourcemap: !isDemo,
    },

    css: {
        preprocessorOptions: {
            scss: {
                api: 'modern-compiler',
            },
        },
    },

    resolve: {
        alias: {
            // Before `content`, as the first that matches is used.
            ...editionAliases,
            'common-ui': path.resolve(__dirname, './packages/common-ui/src'),
            // Content files import every package by name, whichever package's build they're part of.
            'common-data': path.resolve(__dirname, './packages/common-data/src'),
            'engine': path.resolve(__dirname, './packages/engine/src'),
            'content': path.resolve(__dirname, './content'),
        },
    },

    plugins: [
        react({
            // These two hold the connection to the game. If they were refreshed in place, as other components are when changed during `npm run dev:live`,
            // they'd leave the game and join it again, and a viewscreen that was hosting it would end it for everyone. This has the page reload instead, and then rejoin.
            exclude: [/\/node_modules\//, /\/(GameUI|PlayerUI)\.tsx$/],
        }),
        svgr(),
        preventSVGEmit(),
        checkEdition(),
        viteTsConfigPaths(),
    ],
};
