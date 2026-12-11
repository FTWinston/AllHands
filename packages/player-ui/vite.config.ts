import { defineConfig } from 'vite';
import { baseViteConfig } from '../../vite.config.base';
import * as path from 'path';

export default defineConfig({
    ...baseViteConfig,
    build: {
        ...baseViteConfig.build,
        chunkSizeWarningLimit: 600,
    },
    resolve: {
        alias: {
            ...baseViteConfig.resolve?.alias,
            src: path.resolve(__dirname, 'src'),
        },
    },
});