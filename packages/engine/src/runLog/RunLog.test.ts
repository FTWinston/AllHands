import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFileRunLog } from './RunLog';

let directory: string;

beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'run-log-'));
});

afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(directory, { recursive: true, force: true });
});

describe('createFileRunLog', () => {
    it('writes a line of JSON for each event, making the folder if need be', () => {
        const folder = path.join(directory, 'new', 'folder');
        const log = createFileRunLog(folder, 'abc');
        log.write({ type: 'paused', at: 5, t: 1 });
        log.write({ type: 'resumed', at: 6, t: 1 });
        log.close();
        log.write({ type: 'closed', at: 7, t: 1 });

        const [file, ...others] = fs.readdirSync(folder);
        expect(others).toEqual([]);
        expect(file).toMatch(/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d_abc\.jsonl$/);
        expect(fs.readFileSync(path.join(folder, file), 'utf-8')).toBe('{"type":"paused","at":5,"t":1}\n{"type":"resumed","at":6,"t":1}\n');
    });

    it('has each event in the file straight away, in case the game never gets to close it', () => {
        const log = createFileRunLog(directory, 'abc');
        const [file] = fs.readdirSync(directory);

        for (const type of ['paused', 'resumed'] as const) {
            log.write({ type, at: 5, t: 1 });
            expect(fs.readFileSync(path.join(directory, file), 'utf-8').trimEnd().split('\n').at(-1)).toBe(`{"type":"${type}","at":5,"t":1}`);
        }

        log.close();
    });

    it('says so once, and carries on, if it cannot be written', () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const inTheWay = path.join(directory, 'file');
        fs.writeFileSync(inTheWay, '');

        const log = createFileRunLog(inTheWay, 'abc');
        log.write({ type: 'paused', at: 5, t: 1 });
        log.close();

        expect(error).toHaveBeenCalledOnce();
    });
});
