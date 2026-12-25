import { distanceSq } from 'common-data/features/space/utils/vectors';
import type { Vector2D } from 'common-data/features/space/types/Vector2D';

/** The size of a hex cell in CSS pixels, when the view isn't zoomed out. */
export const normalCellRadius = 32;

/** How much of space the view can show from top to bottom, in world units, at its widest. Anything too far away to fit in that is left out. */
const maxViewHeight = 110;

/** The narrowest a view can be for its height, before its width decides how far it can zoom out. */
const widescreen = 16 / 9;

/** How much of each side of the view to keep clear, as a fraction of its size. Hails are along the bottom, up to three lines of them, and the objective and hull warning at the top. */
const insets = { left: 0.08, right: 0.08, top: 0.12, bottom: 0.28 };

/** How much space to leave around each contact, in world units: a ship's drawing reaches 1, and the reticles around it nearly 2. */
const contactMargin = 2;

/** Zoom out this much further than is needed, so that the view doesn't creep outwards for as long as something is moving away. */
const spareRoom = 0.92;

/** Only zoom back in once there's room to do so by this much, for this long (in milliseconds), so that the view isn't forever changing. */
const zoomInRatio = 1.25;
const zoomInDelay = 1500;

/** Roughly how long the view takes to catch up with where it should be, in seconds. */
const smoothTime = 0.5;

/** How close to where it should be the view has to get before it's put exactly there: in world units, or as a proportion of the zoom. */
const settledDistance = 0.002;

type Size = { width: number; height: number };
type Box = { left: number; right: number; top: number; bottom: number };

export type CameraView = { center: Vector2D; cellRadius: number };

/** A number that eases towards a target that can change at any time, without ever jumping or overshooting. */
class EasedNumber {
    private velocity = 0;

    constructor(public value: number) {}

    /** `elapsed` is in seconds. */
    update(target: number, elapsed: number) {
        // A critically damped spring, which is exact however long it has been.
        const stiffness = 2 / smoothTime;
        const decay = Math.exp(-stiffness * elapsed);
        const offset = this.value - target;
        const push = (this.velocity + stiffness * offset) * elapsed;

        this.velocity = (this.velocity - stiffness * push) * decay;
        this.value = target + (offset + push) * decay;

        // It would otherwise only ever get closer, and the grid is slower to draw whenever the zoom has changed.
        if (Math.abs(this.value - target) < settledDistance && Math.abs(this.velocity) < settledDistance) {
            this.value = target;
            this.velocity = 0;
        }

        return this.value;
    }
}

function getMinCellRadius(screen: Size) {
    return Math.min(normalCellRadius, Math.min(screen.height, screen.width / widescreen) / maxViewHeight);
}

/** The biggest a hex cell can be with the whole of the box in the clear part of the screen, in CSS pixels. */
function getCellRadiusToFit(box: Box, screen: Size) {
    return Math.min(
        screen.width * (1 - insets.left - insets.right) / (box.right - box.left),
        screen.height * (1 - insets.top - insets.bottom) / (box.bottom - box.top)
    );
}

function extendBox(box: Box, { x, y }: Vector2D): Box {
    return {
        left: Math.min(box.left, x - contactMargin),
        right: Math.max(box.right, x + contactMargin),
        top: Math.min(box.top, y - contactMargin),
        bottom: Math.max(box.bottom, y + contactMargin),
    };
}

/** The area that holds our own ship and every contact, other than any that are too far away for the view to show along with those that are nearer. */
function getActionArea(ship: Vector2D, contacts: readonly Vector2D[], screen: Size): Box {
    const minCellRadius = getMinCellRadius(screen);
    const nearestFirst = [...contacts].sort((a, b) => distanceSq(ship, a) - distanceSq(ship, b));
    let area = extendBox({ left: ship.x, right: ship.x, top: ship.y, bottom: ship.y }, ship);

    for (const contact of nearestFirst) {
        const extended = extendBox(area, contact);

        if (getCellRadiusToFit(extended, screen) >= minCellRadius) {
            area = extended;
        }
    }

    return area;
}

/** The nearest to `value` that keeps the area from `start` to `end` in the clear part of a view that's `size` across. */
function shiftToFit(value: number, start: number, end: number, size: number, startInset: number, endInset: number) {
    const lowest = end - size * (0.5 - endInset);
    const highest = start + size * (0.5 - startInset);

    return lowest > highest ? (lowest + highest) / 2 : Math.max(lowest, Math.min(highest, value));
}

/**
 * Decides where the viewscreen looks, and how far it's zoomed out, so that it shows everything that's going on.
 * Our own ship is in the middle whenever everything fits like that. If it doesn't, the view shifts just far enough that it does, and zooms out if that's not enough.
 */
export class ActionCamera {
    private lastTime = 0;
    /** What the view is zooming to. */
    private targetCellRadius = normalCellRadius;
    /** Since when there has been room to zoom in, or null while there isn't. */
    private roomySince: number | null = null;
    /** Where the view is now. Null until it has been used, as there's nothing yet to ease from. The shift is from our own ship, so that the view keeps up with it however fast it goes. */
    private eased: { shiftX: EasedNumber; shiftY: EasedNumber; zoom: EasedNumber } | null = null;

    /** Call this once per frame. `time` is in real milliseconds, not the game's, so that the view moves no differently when the game is slowed down. */
    update(ship: Vector2D, contacts: readonly Vector2D[], screen: Size, time: number): CameraView {
        const area = getActionArea(ship, contacts, screen);
        this.updateZoom(getCellRadiusToFit(area, screen), getMinCellRadius(screen), time);

        const width = screen.width / this.targetCellRadius;
        const height = screen.height / this.targetCellRadius;
        const shiftX = shiftToFit(ship.x, area.left, area.right, width, insets.left, insets.right) - ship.x;
        const shiftY = shiftToFit(ship.y, area.top, area.bottom, height, insets.top, insets.bottom) - ship.y;
        // Easing the logarithm makes zooming look equally fast however far out the view is.
        const zoom = Math.log(this.targetCellRadius);

        this.eased ??= { shiftX: new EasedNumber(shiftX), shiftY: new EasedNumber(shiftY), zoom: new EasedNumber(zoom) };
        const elapsed = Math.max(0, time - this.lastTime) / 1000;
        this.lastTime = time;

        return {
            center: {
                x: ship.x + this.eased.shiftX.update(shiftX, elapsed),
                y: ship.y + this.eased.shiftY.update(shiftY, elapsed),
            },
            cellRadius: Math.exp(this.eased.zoom.update(zoom, elapsed)),
        };
    }

    /** Forget where the view was, so that it's put straight where it should be when it's next used. */
    reset() {
        this.targetCellRadius = normalCellRadius;
        this.roomySince = null;
        this.eased = null;
    }

    private updateZoom(fittingCellRadius: number, minCellRadius: number, time: number) {
        const clamp = (cellRadius: number) => Math.max(minCellRadius, Math.min(normalCellRadius, cellRadius));

        if (fittingCellRadius < this.targetCellRadius) {
            this.targetCellRadius = clamp(fittingCellRadius * spareRoom);
        }

        if (this.targetCellRadius >= normalCellRadius || fittingCellRadius < this.targetCellRadius * zoomInRatio) {
            this.roomySince = null;
            return;
        }

        this.roomySince ??= time;

        if (time - this.roomySince >= zoomInDelay) {
            this.targetCellRadius = clamp(fittingCellRadius * spareRoom);
            this.roomySince = null;
        }
    }
}
