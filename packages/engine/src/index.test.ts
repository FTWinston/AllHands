import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getFreePort, testServerConfig } from 'src/testUtils';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { startServer } from './index';

vi.mock('electron', () => ({ app: { isPackaged: true } }));

/** Stands in for where a packaged app keeps the players' client, so these don't need it to have been built. */
const resourcesPath = mkdtempSync(path.join(tmpdir(), 'all-hands-server-test-'));

beforeAll(() => {
    Object.assign(process, { resourcesPath });
    const assets = path.join(resourcesPath, 'app', 'player-ui', 'assets');
    mkdirSync(assets, { recursive: true });
    writeFileSync(path.join(assets, '..', 'index.html'), '<!doctype html>');
    writeFileSync(path.join(assets, 'index-Ab12Cd34.js'), '');
});

afterAll(() => {
    rmSync(resourcesPath, { recursive: true });
});

let stop: (() => Promise<void>) | undefined;

async function start(httpPort: number) {
    stop = await startServer({ ...testServerConfig, httpPort });
}

afterEach(async () => {
    await stop?.();
    stop = undefined;
});

describe('startServer', () => {
    it("doesn't exit when it's stopped, or listen for errors that nothing caught, as those are up to the app", async () => {
        const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);

        // Hosting the first game can load packages with listeners of their own, so only what the next one adds counts.
        await start(await getFreePort());
        await stop!();
        const listeners = process.listeners('uncaughtException');

        await start(await getFreePort());
        expect(process.listeners('uncaughtException')).toEqual(listeners);
        await stop!();
        expect(exit).not.toHaveBeenCalled();
        exit.mockRestore();
    });

    it("fails if something else is using its port, and works once that's gone", async () => {
        const port = await getFreePort();
        const other = createServer();
        await new Promise<void>(resolve => other.listen(port, resolve));

        await expect(start(port)).rejects.toMatchObject({ code: 'EADDRINUSE' });

        await new Promise(resolve => other.close(resolve));
        await start(port);
        await expect(fetch(`http://localhost:${port}`)).resolves.toBeDefined();
    });

    it('lets phones keep the files that have a hash of what they hold in their names, but has them check the page itself each time', async () => {
        const port = await getFreePort();
        await start(port);
        const getCaching = async (file: string) => {
            const response = await fetch(`http://localhost:${port}/${file}`);
            expect(response.status).toBe(200);
            return response.headers.get('cache-control');
        };

        expect(await getCaching('')).toBe('public, max-age=0');
        expect(await getCaching('assets/index-Ab12Cd34.js')).toBe('public, max-age=31536000, immutable');
    });
});
