import fs from 'fs';
import os from 'os';
import path from 'path';

import { chooseIpAddress } from './chooseIpAddress';

import type { ServerConfig } from 'common-data/types/ServerConfig';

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
