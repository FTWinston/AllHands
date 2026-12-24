import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import viteConfig from './vite.config.storybook';
import unitConfig from './vitest.unit.config';

/** Every test project: those in `vitest.unit.config.ts`, and Storybook's. Storybook's own test panel looks for this file. */
export default defineConfig({
    test: {
        ...unitConfig.test,
        projects: [
            ...unitConfig.test?.projects ?? [],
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
