import { getFreePort, testServerConfig } from 'src/testUtils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startServer } from './index';

vi.mock('electron', () => ({ app: { isPackaged: false } }));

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
});
