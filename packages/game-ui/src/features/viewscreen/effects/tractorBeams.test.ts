import { GameObjectInfo } from 'common-data/features/space/types/GameObjectInfo';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TractorBeams } from './tractorBeams';

// There's nothing here to load drawings with.
vi.mock('common-ui/features/spacemap/utils/svgBitmapCache', () => ({ getSvgBitmap: () => undefined }));

describe('TractorBeams', () => {
    let beams: TractorBeams;

    beforeEach(() => {
        beams = new TractorBeams();
    });

    /** Three ships, each holding whichever it's given, if any. */
    const ships = (holding: Partial<Record<'a' | 'b' | 'c', string>>) => Object.fromEntries(
        (['a', 'b', 'c'] as const).map(id => [id, { id, tractorTargetId: holding[id] ?? '' }])
    ) as unknown as Record<string, GameObjectInfo>;

    it('has none while no ship is holding another', () => {
        beams.update(ships({}), 0);
        expect(beams.getBeams(0)).toEqual([]);
    });

    it('fades in, and stays for as long as it holds', () => {
        beams.update(ships({ a: 'b' }), 1000);
        expect(beams.getBeams(1000)).toEqual([{ sourceId: 'a', targetId: 'b', strength: 0 }]);

        for (const time of [2000, 60000]) {
            beams.update(ships({ a: 'b' }), time);
            expect(beams.getBeams(time)).toEqual([{ sourceId: 'a', targetId: 'b', strength: 1 }]);
        }
    });

    it('fades out once it lets go', () => {
        beams.update(ships({ a: 'b' }), 0);
        beams.update(ships({}), 1000);

        beams.update(ships({}), 1200);
        const [{ strength }] = beams.getBeams(1200);
        expect(strength).toBeGreaterThan(0);
        expect(strength).toBeLessThan(1);

        beams.update(ships({}), 2000);
        expect(beams.getBeams(2000)).toEqual([]);
    });

    it('lets go of a ship that has gone', () => {
        beams.update(ships({ a: 'b' }), 0);
        const { b: _gone, ...rest } = ships({ a: 'b' });

        beams.update(rest, 1000);
        beams.update(rest, 2000);

        expect(beams.getBeams(2000)).toEqual([]);
    });

    it('moves to another ship as a new beam, and can hold each other\'s', () => {
        beams.update(ships({ a: 'b', b: 'a' }), 0);
        beams.update(ships({ a: 'c', b: 'a' }), 1000);

        const getPairs = (time: number) => beams.getBeams(time).map(({ sourceId, targetId }) => sourceId + targetId).sort();
        expect(getPairs(1000)).toEqual(['ab', 'ac', 'ba']);

        beams.update(ships({ a: 'c', b: 'a' }), 2000);
        expect(getPairs(2000)).toEqual(['ac', 'ba']);
    });
});
