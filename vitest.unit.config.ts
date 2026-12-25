import { defineConfig } from 'vitest/config';
import viteConfig from './vite.config.storybook';

/** Far longer than any of these should take, as they can be several times slower when the computer is busy, such as with another worktree's tests. */
const timeouts = { testTimeout: 30_000, hookTimeout: 60_000 };

/**
 * Every test project apart from those that need a browser, which `vitest.config.ts` adds to these: Storybook's, and the music's balance.
 * They have a config of their own because Vitest sets up every project in the one it's given, even with `--project`,
 * and setting up Storybook takes longer than running most test files.
 */
export default defineConfig({
    test: {
        // A test's logs are only worth seeing if it fails, and the engine's would bury a failure.
        silent: 'passed-only',
        projects: [
            {
                // Traditional unit tests - inherit base config.
                ...viteConfig,
                test: {
                    name: 'unit',
                    include: ['packages/*/src/**/*.test.{js,ts,jsx,tsx}', 'content/**/*.test.{ts,tsx}'],
                    exclude: ['**/*.data.test.ts', '**/*.balance.test.ts', '**/*.audio.test.ts'],
                    setupFiles: ['vitest.setup.ts'],
                    environment: 'node',
                    ...timeouts,
                    // Colyseus calls process.send(), which breaks vitest's child-process (forks) pool.
                    pool: 'threads',
                },
            },
            {
                // Simulations that play encounters out to see whether they're tuned right. They're slow, and fail when tuning changes, so aren't run on CI.
                ...viteConfig,
                test: {
                    name: 'balance',
                    include: ['packages/*/src/**/*.balance.test.ts', 'content/**/*.balance.test.ts'],
                    setupFiles: ['vitest.setup.ts'],
                    environment: 'node',
                    ...timeouts,
                    pool: 'threads',
                },
            },
            {
                // Checks on the game's data (e.g. card synergy tags), which can fail while that data is a work in progress, so aren't run on CI.
                ...viteConfig,
                test: {
                    name: 'data',
                    include: ['packages/*/src/**/*.data.test.ts', 'content/**/*.data.test.ts'],
                    setupFiles: ['vitest.setup.ts'],
                    environment: 'node',
                    ...timeouts,
                    pool: 'threads',
                },
            },
        ],
    },
});
