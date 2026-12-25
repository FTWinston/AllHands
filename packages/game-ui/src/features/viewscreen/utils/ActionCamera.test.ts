import { describe, expect, it } from 'vitest';
import { ActionCamera, normalCellRadius, type CameraView } from './ActionCamera';
import type { Vector2D } from 'common-data/features/space/types/Vector2D';

const screen = { width: 1920, height: 1080 };
const origin = { x: 0, y: 0 };

/** Where on the screen something is, in pixels from the top left. */
function getScreenPosition(view: CameraView, { x, y }: Vector2D) {
    return {
        x: screen.width / 2 + (x - view.center.x) * view.cellRadius,
        y: screen.height / 2 + (y - view.center.y) * view.cellRadius,
    };
}

function expectOnScreen(view: CameraView, ...positions: Vector2D[]) {
    for (const position of positions) {
        const { x, y } = getScreenPosition(view, position);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(screen.width);
        expect(y).toBeGreaterThan(0);
        // Clear of a hail with three lines.
        expect(y).toBeLessThan(screen.height * 0.735);
    }
}

/** Run a camera for a while, at 50 frames a second, returning the view from each frame. */
function run(camera: ActionCamera, seconds: number, startTime: number, getContacts: (time: number) => Vector2D[], ship = origin) {
    return Array.from({ length: seconds * 50 }, (_, index) => {
        const time = startTime + index * 20;
        return camera.update(ship, getContacts(time), screen, time);
    });
}

describe('ActionCamera', () => {
    it('stays on our own ship, at the usual zoom, while everything fits', () => {
        const view = new ActionCamera().update({ x: 100, y: 50 }, [{ x: 108, y: 54 }, { x: 95, y: 45 }], screen, 0);

        expect(view.center.x).toBeCloseTo(100);
        expect(view.center.y).toBeCloseTo(50);
        expect(view.cellRadius).toBeCloseTo(normalCellRadius);
    });

    it('shifts, without zooming, if that is enough', () => {
        const contact = { x: 35, y: 0 };
        const view = new ActionCamera().update(origin, [contact], screen, 0);

        expect(view.center.x).toBeGreaterThan(0);
        expect(view.cellRadius).toBeCloseTo(normalCellRadius);
        expectOnScreen(view, origin, contact);
    });

    it('zooms out to show contacts on both sides', () => {
        const contacts = [{ x: 0, y: -29 }, { x: 0, y: 29 }];
        const view = new ActionCamera().update(origin, contacts, screen, 0);

        expect(view.cellRadius).toBeLessThan(normalCellRadius);
        expectOnScreen(view, origin, ...contacts);
    });

    it('shows the whole of the cordon in Quiet Running from where the crew starts', () => {
        const pickets = Array.from({ length: 6 }, (_, index) => ({
            x: 70 + 28 * Math.cos(index * Math.PI / 3),
            y: 28 * Math.sin(index * Math.PI / 3),
        }));

        expectOnScreen(new ActionCamera().update(origin, pickets, screen, 0), origin, ...pickets);
    });

    it('leaves out anything too far away, in favour of what is nearer', () => {
        const near = { x: 10, y: 0 };
        const view = new ActionCamera().update(origin, [{ x: 0, y: 400 }, near], screen, 0);

        expect(view.cellRadius).toBeCloseTo(normalCellRadius);
        expect(view.center).toEqual(origin);
    });

    it('eases out when something appears, without ever jumping', () => {
        const camera = new ActionCamera();
        const contacts = [{ x: 0, y: -29 }, { x: 0, y: 29 }];
        const views = [...run(camera, 1, 0, () => []), ...run(camera, 8, 1000, () => contacts)];

        const wholeChange = normalCellRadius - views.at(-1)!.cellRadius;

        views.slice(1).forEach((view, index) => {
            expect(Math.abs(view.cellRadius - views[index].cellRadius)).toBeLessThan(wholeChange / 10);
        });
        expectOnScreen(views.at(-1)!, ...contacts);
        // It comes to a stop, rather than forever getting closer.
        expect(views.at(-1)).toEqual(views.at(-2));
    });

    it('waits before zooming back in', () => {
        const camera = new ActionCamera();
        const [zoomedOut] = run(camera, 1, 0, () => [{ x: 0, y: -29 }, { x: 0, y: 29 }]).slice(-1);
        const views = run(camera, 10, 1000, () => []);

        expect(views[50].cellRadius).toBeCloseTo(zoomedOut.cellRadius);
        expect(views.at(-1)!.cellRadius).toBeCloseTo(normalCellRadius);
    });

    it('does not keep changing its zoom for contacts that only circle about', () => {
        const camera = new ActionCamera();
        const getContacts = (time: number) => [{ x: 0, y: -29 + Math.sin(time / 700) }, { x: 0, y: 29 + Math.cos(time / 700) }];
        run(camera, 6, 0, getContacts);
        const zooms = new Set(run(camera, 20, 6000, getContacts).map(view => view.cellRadius));

        expect(zooms.size).toBe(1);
    });

    it('keeps up with our own ship however fast it goes', () => {
        const camera = new ActionCamera();
        const views = Array.from({ length: 100 }, (_, index) => {
            const ship = { x: index * 3, y: 0 };
            return { ship, view: camera.update(ship, [], screen, index * 20) };
        });

        for (const { ship, view } of views) {
            expect(view.center.x).toBeCloseTo(ship.x);
        }
    });

    it('goes straight to the right view after being reset', () => {
        const camera = new ActionCamera();
        const contacts = [{ x: 0, y: -29 }, { x: 0, y: 29 }];
        run(camera, 1, 0, () => []);
        camera.reset();

        expectOnScreen(camera.update(origin, contacts, screen, 1000), ...contacts);
    });
});
