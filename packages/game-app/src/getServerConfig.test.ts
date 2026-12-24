import fs from 'fs';
import os from 'os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getServerConfig } from './getServerConfig';

describe('getServerConfig', () => {
    beforeEach(() => {
        vi.spyOn(os, 'networkInterfaces').mockReturnValue({
            'Wi-Fi': [{ family: 'IPv4', address: '192.168.1.20', internal: false, netmask: '255.255.255.0', mac: '00:00:00:00:00:00', cidr: '192.168.1.20/24' }],
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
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
});
