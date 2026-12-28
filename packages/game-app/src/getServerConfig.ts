import fs from 'fs';
import os from 'os';
import path from 'path';

import { app } from 'electron';

import { chooseIpAddress } from './chooseIpAddress';

import type { RunLogConfig, RunSource, ServerConfig } from 'common-data/types/ServerConfig';

const runSources: readonly RunSource[] = ['dev', 'test', 'real'];

/** Things that a game leaves behind are kept in the repository, or once packaged, with the rest of the app's data. */
function getDataPath(name: string) {
    return app.isPackaged ? path.join(app.getPath('userData'), name) : path.join(__dirname, '..', '..', '..', name);
}

/**
 * Each run's log goes in the repository's `run-logs` folder, or once packaged, with the rest of the app's data.
 * RUN_LOG_DIR puts them somewhere else, and RUN_SOURCE says what the run is for, such as `test` for a test game.
 */
function getRunLogConfig(): RunLogConfig {
    const directory = process.env.RUN_LOG_DIR
        ? path.resolve(process.env.RUN_LOG_DIR)
        : getDataPath('run-logs');

    const source = runSources.find(candidate => candidate === process.env.RUN_SOURCE);
    if (process.env.RUN_SOURCE && !source) {
        console.warn(`RUN_SOURCE should be one of ${runSources.join(', ')}, not ${process.env.RUN_SOURCE}`);
    }

    return { directory, source: source ?? (app.isPackaged ? 'real' : 'dev') };
}

export function getServerConfig() {
    const serverConfigFromFile: Partial<ServerConfig> = JSON.parse(
        fs.readFileSync(
            path.join(__dirname, '..', 'config', 'server.json'),
            'utf-8'
        )
    );

    const serverDefaults: ServerConfig = {
        ipAddress: '',
        httpPort: 2567,
        pingInterval: 1000,
        tickRate: 20,
        patchRate: 20,
        simulateLatencyMs: 0,
        multiship: false,
        timeScale: 1,
        runLogs: getRunLogConfig(),
        savedRunFile: path.join(getDataPath('saves'), 'single-crew.json'),
    };

    // Only acted on by an engine built with dev tools.
    const devStart = process.env.DEV_START;

    const serverConfig: ServerConfig = {
        ...serverDefaults,
        ...serverConfigFromFile,
        ...(devStart && { devStart }),
    };

    serverConfig.ipAddress = serverConfig.ipAddress.trim() || chooseIpAddress(os.networkInterfaces());

    return serverConfig;
}
