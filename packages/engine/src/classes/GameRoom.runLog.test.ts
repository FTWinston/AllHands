import fs from 'fs';
import os from 'os';
import path from 'path';
import { roomIdentifier } from 'common-data/utils/constants';
import { setupGameRoom } from 'src/testUtils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GameRoom } from './GameRoom';
import type { RunLogEntry } from '../runLog/RunLog';

const rooms = setupGameRoom();
let directory: string;

beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'run-log-'));
});

afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
});

async function createRoom(options: object) {
    const room = await rooms.getServer().createRoom(roomIdentifier, options) as unknown as GameRoom;
    room.setTimestep();
    room.state.sceneChangeDelay = 0;
    return room;
}

describe('GameRoom run logs', () => {
    it('logs a run from its start until the room closes', async () => {
        const room = await createRoom({ runLogs: { directory, source: 'test' } });
        await rooms.getServer().connectTo(room as never, { type: 'ship' });
        expect(fs.readdirSync(directory)).toEqual([]);

        room.startNow();
        room.pause();
        room.startOrResume();
        await room.disconnect();

        // It's paused again as everyone leaves.
        const [file] = fs.readdirSync(directory);
        const text = fs.readFileSync(path.join(directory, file), 'utf-8');
        const entries = text.trimEnd().split('\n').map(line => JSON.parse(line) as RunLogEntry);
        expect(entries.map(entry => entry.type)).toEqual(['runStarted', 'sectorEntered', 'paused', 'resumed', 'paused', 'closed']);
        expect(entries[0]).toMatchObject({ source: 'test', seed: expect.any(Number) as number });
    });

    it('keeps no log unless told where to', async () => {
        const room = await createRoom({});
        room.startNow();
        await room.disconnect();
        expect(fs.readdirSync(directory)).toEqual([]);
    });
});
