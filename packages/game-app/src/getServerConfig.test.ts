import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getServerConfig } from './getServerConfig';

const app = vi.hoisted(() => ({ isPackaged: false, getPath: (name: string) => `/data/${name}` }));
vi.mock('electron', () => ({ app }));

describe('getServerConfig', () => {
    beforeEach(() => {
        vi.spyOn(os, 'networkInterfaces').mockReturnValue({
            'Wi-Fi': [{ family: 'IPv4', address: '192.168.1.20', internal: false, netmask: '255.255.255.0', mac: '00:00:00:00:00:00', cidr: '192.168.1.20/24' }],
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
        app.isPackaged = false;
    });

    const read = (config: object) => {
        vi.spyOn(fs, 'readFileSync').mockReturnValue(JSON.stringify(config));
        return getServerConfig();
    };

    it('uses what the file says, with defaults for the rest', () => {
        expect(read({ httpPort: 1234, ipAddress: '10.0.0.5' })).toMatchObject({ httpPort: 1234, ipAddress: '10.0.0.5', tickRate: 20 });
    });

    it('chooses an address if the file has none, or a blank one', () => {
        expect(read({}).ipAddress).toBe('192.168.1.20');
        expect(read({ ipAddress: '' }).ipAddress).toBe('192.168.1.20');
        expect(read({ ipAddress: '  ' }).ipAddress).toBe('192.168.1.20');
    });

    it('saves games in the repository, or once packaged, with the app\'s data', () => {
        expect(read({}).savedRunFile).toBe(path.resolve(__dirname, '../../../saves/single-crew.json'));
        app.isPackaged = true;
        expect(read({}).savedRunFile).toBe(path.join('/data/userData/saves/single-crew.json'));
    });

    it('keeps logs of runs in the repository, or once packaged, with the app\'s data', () => {
        expect(read({}).runLogs).toEqual({ directory: path.resolve(__dirname, '../../../run-logs'), source: 'dev' });

        app.isPackaged = true;
        expect(read({}).runLogs).toEqual({ directory: path.join('/data/userData', 'run-logs'), source: 'real' });
    });

    it('can be told where to keep logs, and what a run is for', () => {
        vi.stubEnv('RUN_LOG_DIR', '/elsewhere');
        vi.stubEnv('RUN_SOURCE', 'test');
        expect(read({}).runLogs).toEqual({ directory: path.resolve('/elsewhere'), source: 'test' });
    });
});
