import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EngineTrails, trailDuration } from './engineTrails';
import { ObjectTracker, TrackedObject } from './objectTracker';

// There's nothing here to load drawings with.
vi.mock('common-ui/features/spacemap/utils/svgBitmapCache', () => ({ getSvgBitmap: () => undefined }));

const frame = 20;

describe('EngineTrails', () => {
    let trails: EngineTrails;
    let tracker: ObjectTracker;

    beforeEach(() => {
        trails = new EngineTrails();
        tracker = new Map();
    });

    function place(x: number, details: Partial<TrackedObject> = {}) {
        tracker.set('ship', {
            x, y: 0, angle: 0, name: 'Ship', appearance: 'chevron', relationship: RelationshipType.Self,
            isShip: true, speed: 1, isPresent: true, lastSeenTime: 0, ...details,
        });
    }

    /** Fly to the right at one unit a second, drawing every frame. */
    function fly(from: number, to: number, details?: Partial<TrackedObject>) {
        for (let time = from; time <= to; time += frame) {
            place(time / 1000, details);
            trails.update(tracker, time);
        }
    }

    it('follows both engines of a ship that has two, either side of the middle', () => {
        fly(0, 1000);

        const { engines } = trails.getPoints('ship').at(-1)!;
        expect(engines).toHaveLength(2);
        expect(engines[0].x).toBeCloseTo(engines[1].x);
        expect(engines[0].y).toBeCloseTo(-engines[1].y);
        expect(engines[0].x).toBeLessThan(1);
    });

    it('follows the one engine of a ship that has one', () => {
        fly(0, 1000, { appearance: 'swallowtail-interceptor' });

        expect(trails.getPoints('ship').at(-1)!.engines).toEqual([{ x: expect.closeTo(0.15) as number, y: expect.closeTo(0) as number }]);
    });

    it('always reaches the ship, without keeping a point for every frame', () => {
        fly(0, 1000);

        const points = trails.getPoints('ship');
        expect(points.at(-1)!.time).toBe(1000);
        expect(points.length).toBeGreaterThan(8);
        expect(points.length).toBeLessThan(15);
    });

    it('is gone once it has had time to fade', () => {
        fly(0, trailDuration + 2000);
        expect(trails.getPoints('ship')[0].time).toBeGreaterThanOrEqual(2000);
    });

    it('goes on fading after the ship has gone', () => {
        fly(0, 1000);
        place(1, { isPresent: false });

        trails.update(tracker, 1000 + trailDuration / 2);
        expect(trails.getPoints('ship').length).toBeGreaterThan(0);

        trails.update(tracker, 1001 + trailDuration);
        expect(trails.getPoints('ship')).toEqual([]);
    });

    it('does not join up with where the ship was if it is suddenly somewhere else', () => {
        fly(0, 1000);
        place(50);
        trails.update(tracker, 1020);
        place(50.02);
        trails.update(tracker, 1040);

        expect(trails.getPoints('ship').filter(point => point.isStart).map(point => point.time)).toEqual([0, 1020]);
    });

    it('does not join up with where the ship was if it has not been drawn for a while', () => {
        fly(0, 1000);
        fly(3000, 3100);

        expect(trails.getPoints('ship').filter(point => point.isStart).map(point => point.time)).toEqual([0, 3000]);
    });

    it('has no width where the ship was not moving', () => {
        fly(0, 100, { speed: 0 });
        expect(trails.getPoints('ship').every(point => point.strength === 0)).toBe(true);
    });

    it('is only left by ships', () => {
        fly(0, 100, { appearance: 'circle', isShip: false });
        expect(trails.getPoints('ship')).toEqual([]);
    });
});
