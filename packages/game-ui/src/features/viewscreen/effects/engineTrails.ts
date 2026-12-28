import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { distance } from 'common-data/features/space/utils/vectors';
import { getEngineColor, getEngines } from './engines';
import { getPointOnShip } from './hullEdge';
import { ObjectTracker, TrackedObject } from './objectTracker';

/** How long a trail takes to fade away, in milliseconds. */
export const trailDuration = 5000;

/** How far apart in time the points that make up a trail are, in milliseconds. */
const pointInterval = 100;

/** A ship that hasn't been drawn for this long, in milliseconds, or is suddenly this far away, in world units, starts a new trail, rather than leaving one all the way there. */
const maxGap = 500;
const maxJump = 3;

/** How fast a ship has to go to leave a trail of full width, in world units per second. */
const fullTrailSpeed = 1;

/** Half the width of a new trail, in world units. It gets narrower as it fades. */
const trailHalfWidth = 0.18;

/** A trail is drawn as a few strips on top of each other, each narrower and brighter than the last, for a soft edge. */
const strips = [
    { width: 1, alpha: 0.12 },
    { width: 0.55, alpha: 0.18 },
    { width: 0.22, alpha: 0.4 },
] as const;

/** How many steps a trail fades in. Everything of the same color at the same step is drawn in one go, however many ships there are. */
const fadeSteps = 20;

type TrailPoint = {
    time: number;
    /** Where each of the ship's engines was. */
    engines: Vector2D[];
    /** How wide the trail is here, from 0 to 1, from how fast the ship was going. */
    strength: number;
    /** Whether this isn't joined to the point before it. */
    isStart: boolean;
};

/** The trails that ships' engines leave behind them, by the ship's ID. A ship's trail goes on fading after the ship itself has gone. */
export class EngineTrails {
    private readonly trails = new Map<string, TrailPoint[]>();

    /** Extend every ship's trail to where it is now. Call this once per frame, once the tracker is up to date. */
    update(tracker: ObjectTracker, time: number) {
        for (const [id, points] of this.trails) {
            const firstLeft = points.findIndex(point => time - point.time <= trailDuration);

            if (firstLeft === -1) {
                this.trails.delete(id);
            } else {
                points.splice(0, firstLeft);
            }
        }

        for (const [id, ship] of tracker) {
            if (ship.isPresent && ship.isShip) {
                this.extend(id, ship, time);
            }
        }
    }

    private extend(id: string, ship: TrackedObject, time: number) {
        const engines = getEngines(ship.appearance).map(engine => getPointOnShip(ship, engine));
        const points = this.trails.get(id) ?? [];
        const last = points.at(-1);
        const isStart = !last || time - last.time > maxGap || distance(last.engines[0], engines[0]) > maxJump;

        // The last point moves along with the ship, until it's far enough from the one before it to be left behind.
        if (!isStart && !last.isStart && points.length > 1 && time - points[points.length - 2].time < pointInterval) {
            points.pop();
        }

        points.push({ time, engines, strength: Math.min(1, ship.speed / fullTrailSpeed), isStart });
        this.trails.set(id, points);
    }

    /** The points that make up a ship's trail, oldest first. */
    getPoints(id: string): readonly TrailPoint[] {
        return this.trails.get(id) ?? [];
    }

    /** Draw every trail. The context should be in world coordinates. */
    draw(ctx: CanvasRenderingContext2D, tracker: ObjectTracker, time: number) {
        /** What to fill for each strip, at each step of fading, by color. */
        const paths = new Map<string, Path2D[][]>();

        for (const [id, points] of this.trails) {
            const ship = tracker.get(id);

            if (ship) {
                const color = getEngineColor(ship.relationship);
                let colorPaths = paths.get(color);

                if (!colorPaths) {
                    colorPaths = Array.from({ length: fadeSteps }, () => strips.map(() => new Path2D()));
                    paths.set(color, colorPaths);
                }

                addTrail(colorPaths, points, time);
            }
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        for (const [color, colorPaths] of paths) {
            ctx.fillStyle = color;

            colorPaths.forEach((stepPaths, step) => {
                const brightness = 1 - (step + 0.5) / fadeSteps;

                stepPaths.forEach((path, i) => {
                    ctx.globalAlpha = strips[i].alpha * brightness;
                    ctx.fill(path);
                });
            });
        }

        ctx.restore();
    }
}

/** How far through fading away a point is, from 0 to 1. */
function getFade(point: TrailPoint, time: number) {
    return Math.max(0, Math.min(1, (time - point.time) / trailDuration));
}

/** From the middle of a trail to its edge at one of its points, before it's narrowed for each strip. */
function getEdge(points: readonly TrailPoint[], index: number, engine: number, time: number): Vector2D {
    const point = points[index];
    const next = points.at(index + 1);
    const before = point.isStart || index === 0 ? point : points[index - 1];
    const after = next && !next.isStart ? next : point;
    const x = after.engines[engine].x - before.engines[engine].x;
    const y = after.engines[engine].y - before.engines[engine].y;
    const length = Math.hypot(x, y);

    if (length === 0) {
        return { x: 0, y: 0 };
    }

    const scale = trailHalfWidth * point.strength * (1 - getFade(point, time) * 0.6) / length;
    return { x: -y * scale, y: x * scale };
}

/** Add each length of a trail to the paths for how faded it is. */
function addTrail(paths: Path2D[][], points: readonly TrailPoint[], time: number) {
    const getStep = (index: number) => Math.min(fadeSteps - 1, Math.floor(getFade(points[index], time) * fadeSteps));

    // A ship that's staying still leaves nothing to draw.
    const isJoined = (index: number) => index < points.length && !points[index].isStart && Math.max(points[index - 1].strength, points[index].strength) >= 0.02;

    for (let engine = 0; engine < points[0].engines.length; engine++) {
        const middles = points.map(point => point.engines[engine]);
        const edges = points.map((_, i) => getEdge(points, i, engine, time));
        let start = 0;

        while (start < points.length - 1) {
            const step = getStep(start);
            let end = start;

            while (isJoined(end + 1) && getStep(end) === step) {
                end++;
            }

            if (end > start) {
                strips.forEach(({ width }, i) => addOutline(paths[step][i], middles, edges, start, end, width));
            }

            start = Math.max(end, start + 1);
        }
    }
}

/** Add the outline of part of a trail to a path: along one edge, then back along the other. */
function addOutline(path: Path2D, middles: readonly Vector2D[], edges: readonly Vector2D[], start: number, end: number, width: number) {
    path.moveTo(middles[start].x + edges[start].x * width, middles[start].y + edges[start].y * width);

    for (let i = start + 1; i <= end; i++) {
        path.lineTo(middles[i].x + edges[i].x * width, middles[i].y + edges[i].y * width);
    }

    for (let i = end; i >= start; i--) {
        path.lineTo(middles[i].x - edges[i].x * width, middles[i].y - edges[i].y * width);
    }

    path.closePath();
}
