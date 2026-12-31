import { GameObjectInfo, ShipInfo } from 'common-data/features/space/types/GameObjectInfo';
import { getWeaponVisual } from 'common-ui/features/spacemap/utils/weaponVisuals';
import { findHullPoint, getPointOnShip } from './hullEdge';
import { glow, line } from './light';
import { ObjectTracker, TrackedObject } from './objectTracker';
import { shieldRadius } from './shotPaths';

/** How long a beam takes to appear and to go, in milliseconds. */
const fadeInTime = 300;
const fadeOutTime = 400;

/** How far from its ship's center a beam starts, until the ship's drawing has loaded. */
const defaultMuzzleDistance = 0.8;

/** Half the width of a beam where it leaves its ship, in world units. It widens to take in all of the ship it's holding. */
const muzzleHalfWidth = 0.12;

/** The bands of light that run down a beam, back towards the ship that's pulling: how far apart they are, in world units, and how fast they go, in world units per millisecond. */
const bandSpacing = 1;
const bandSpeed = 0.0016;

type TractorBeam = {
    sourceId: string;
    targetId: string;
    startTime: number;
    /** When it let go, or null while it holds. */
    endTime: number | null;
};

/** How bright a beam is, from 0 to 1, as it fades in and then out. */
function getStrength({ startTime, endTime }: TractorBeam, time: number) {
    const fadeIn = Math.min(1, (time - startTime) / fadeInTime);
    const fadeOut = endTime === null ? 1 : 1 - (time - endTime) / fadeOutTime;
    return Math.max(0, Math.min(fadeIn, fadeOut));
}

/** The tractor beams that ships are holding each other in, for as long as they hold, and for a moment after. */
export class TractorBeams {
    private beams: TractorBeam[] = [];

    /** Keep up with which ships are holding which. Call this once per frame. */
    update(objects: Record<string, GameObjectInfo>, time: number) {
        const getTargetId = (sourceId: string) => {
            const targetId = (objects[sourceId] as Partial<ShipInfo> | undefined)?.tractorTargetId;
            return targetId && objects[targetId] ? targetId : null;
        };

        for (const beam of this.beams) {
            if (getTargetId(beam.sourceId) !== beam.targetId) {
                beam.endTime ??= time;
            }
        }

        this.beams = this.beams.filter(({ endTime }) => endTime === null || time - endTime < fadeOutTime);

        for (const sourceId of Object.keys(objects)) {
            const targetId = getTargetId(sourceId);

            if (targetId && !this.beams.some(beam => beam.sourceId === sourceId && beam.endTime === null)) {
                this.beams.push({ sourceId, targetId, startTime: time, endTime: null });
            }
        }
    }

    /** Each beam there is to draw, and how bright it is, from 0 to 1. */
    getBeams(time: number) {
        return this.beams.map(beam => ({ sourceId: beam.sourceId, targetId: beam.targetId, strength: getStrength(beam, time) }));
    }

    /** Draw every beam. The context should be in world coordinates, and adding light to what's there. */
    draw(ctx: CanvasRenderingContext2D, tracker: ObjectTracker, time: number) {
        for (const { sourceId, targetId, strength } of this.getBeams(time)) {
            const source = tracker.get(sourceId);
            const target = tracker.get(targetId);

            if (source && target) {
                drawTractorBeam(ctx, source, target, strength, time);
            }
        }
    }
}

/** Draw a beam: a cone of faint blue light that widens to take in the ship it's holding, with bands running down it towards the ship that's pulling. */
function drawTractorBeam(ctx: CanvasRenderingContext2D, source: TrackedObject, target: TrackedObject, strength: number, time: number) {
    const { color } = getWeaponVisual('tractorBeam');
    const direction = Math.atan2(target.y - source.y, target.x - source.x);
    const muzzle = getPointOnShip(source, findHullPoint(source, direction, defaultMuzzleDistance));
    const length = Math.hypot(target.x - source.x, target.y - source.y) - Math.hypot(muzzle.x - source.x, muzzle.y - source.y);

    if (length <= 0 || strength <= 0) {
        return;
    }

    ctx.save();
    // From here, it runs along the x axis, from the muzzle to the middle of its target.
    ctx.translate(muzzle.x, muzzle.y);
    ctx.rotate(direction);

    const getHalfWidth = (x: number) => muzzleHalfWidth + (shieldRadius - muzzleHalfWidth) * x / length;

    const fade = ctx.createLinearGradient(0, 0, length, 0);
    fade.addColorStop(0, color + 'cc');
    fade.addColorStop(0.35, color + '66');
    fade.addColorStop(1, color + '33');
    ctx.fillStyle = fade;
    ctx.globalAlpha = strength * (0.4 + 0.05 * Math.sin(time * 0.006));
    ctx.beginPath();
    ctx.moveTo(0, -muzzleHalfWidth);
    ctx.lineTo(length, -shieldRadius);
    ctx.arc(length, 0, shieldRadius, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(0, muzzleHalfWidth);
    ctx.closePath();
    ctx.fill();

    line(ctx, 0, -muzzleHalfWidth, length, -shieldRadius, 0.04, color, strength * 0.4);
    line(ctx, 0, muzzleHalfWidth, length, shieldRadius, 0.04, color, strength * 0.4);
    ctx.beginPath();
    ctx.arc(length, 0, shieldRadius, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    const reach = length + shieldRadius;
    for (let along = bandSpacing - time * bandSpeed % bandSpacing; along < reach; along += bandSpacing) {
        // Bowed, like ripples spreading out from the ship that's pulling, though they're going the other way. They fade in and out at each end.
        const bow = Math.sqrt(Math.max(0, 1 - Math.max(0, (along - length) / shieldRadius) ** 2));
        const halfWidth = getHalfWidth(Math.min(along, length)) * bow;
        ctx.globalAlpha = strength * 0.35 * Math.min(1, along / 1.5, (reach - along) / 0.8);
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.07;
        ctx.beginPath();
        ctx.moveTo(along - halfWidth * 0.25, -halfWidth);
        ctx.quadraticCurveTo(along + halfWidth * 0.25, 0, along - halfWidth * 0.25, halfWidth);
        ctx.stroke();
    }

    glow(ctx, 0, 0, 0.6, color, strength * 0.7);
    glow(ctx, 0, 0, 0.2, '#ffffff', strength * 0.6);

    ctx.restore();
}
