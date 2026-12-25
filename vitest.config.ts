import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import viteConfig from './vite.config.storybook';
import unitConfig from './vitest.unit.config';

/** Every test project: those in `vitest.unit.config.ts`, and the ones that need a browser. Storybook's own test panel looks for this file. */
export default defineConfig({
    test: {
        ...unitConfig.test,
        projects: [
            ...unitConfig.test?.projects ?? [],
            {
                // Renders the music offline in a real browser to check how loud each layer is. Slow, and fails whenever the music's sound changes, so isn't run on CI.
                ...viteConfig,
                test: {
                    name: 'music-balance',
                    include: ['packages/*/src/**/*.audio.test.ts'],
                    testTimeout: 180000,
                    browser: {
                        enabled: true,
                        headless: true,
                        instances: [{ browser: 'chromium' }],
                        provider: playwright(),
                    },
                },
            },
            {
                // Storybook tests - inherit base config and add storybook plugin to existing plugins.
                ...viteConfig,
                plugins: [
                    ...[viteConfig.plugins ?? []],
                    storybookTest(),
                ],
                test: {
                    name: 'storybook',
                    browser: {
                        enabled: true,
                        headless: true,
                        instances: [{ browser: 'chromium' }],
                        provider: playwright(),
                    },
                },
            },
        ],
    },
});
