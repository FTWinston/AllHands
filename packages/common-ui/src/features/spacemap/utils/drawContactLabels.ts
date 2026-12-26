import { GameObjectInfo, RelationshipViewer } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getDisplayRelationship } from 'common-data/features/space/utils/getDisplayRelationship';
import { interpolatePosition } from 'common-data/features/space/utils/interpolate';
import { tacticalReticleReach } from './drawTargetReticles';
import { getColors } from './relationshipColors';

/** A contact's label by object id (see `PlayerShipInfo.contactLabels`). */
export type ContactLabels = Readonly<Partial<Record<string, string>>>;

/** How far below a contact's centre its label is drawn, in world units: clear of the ship's drawing. */
const labelOffsetY = 0.95;

/**
 * How far from a contact's centre its label starts, to the right: just clear of tactical's reticle (see `tacticalReticleReach`), should it be targeted,
 * leaving a few pixels between them past the label's plate.
 */
export const contactLabelOffsetX = { world: tacticalReticleReach.world, pixels: tacticalReticleReach.pixels + 6 } as const;

const fontSize = 14;
const backgroundColor = 'rgba(2, 7, 12, 0.75)';

/** How big the marker before a label is, and how far it moves the label along, in pixels. */
const markerSize = 10;
const markerSpace = 14;

/** Trace a marker whose shape says whose side a contact is on, as colour alone doesn't for everyone. They're much like those of military maps. */
function traceRelationshipMarker(ctx: CanvasRenderingContext2D, relationship: RelationshipType, x: number, y: number, radius: number) {
    ctx.beginPath();

    switch (relationship) {
        case RelationshipType.Hostile:
            ctx.moveTo(x, y - radius);
            ctx.lineTo(x + radius, y);
            ctx.lineTo(x, y + radius);
            ctx.lineTo(x - radius, y);
            break;
        case RelationshipType.Friendly:
        case RelationshipType.Self:
            ctx.arc(x, y, radius * 0.9, 0, Math.PI * 2);
            break;
        case RelationshipType.Neutral:
            ctx.rect(x - radius * 0.8, y - radius * 0.8, radius * 1.6, radius * 1.6);
            break;
        default:
            ctx.moveTo(x, y - radius);
            ctx.lineTo(x + radius, y + radius * 0.8);
            ctx.lineTo(x - radius, y + radius * 0.8);
            break;
    }

    ctx.closePath();
}

/**
 * Write each contact's label beside it, after a marker for its relationship to the viewer and in the colour of it, on a dark plate so that it reads over anything.
 * Contacts with no label (e.g. the viewer's own ship) are skipped. The context should be in world units, and not turned.
 * `pixelSize` is how big a pixel is in those units. Make it bigger to write bigger labels, as everything about them is sized by it.
 */
export function drawContactLabels(
    ctx: CanvasRenderingContext2D,
    objects: Iterable<GameObjectInfo>,
    labels: ContactLabels,
    viewer: RelationshipViewer,
    time: number,
    pixelSize: number
) {
    ctx.save();
    ctx.font = `bold ${fontSize * pixelSize}px "Share Tech Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (const object of objects) {
        const label = labels[object.id];
        if (!label) {
            continue;
        }

        const position = interpolatePosition(object.motion, time);
        const x = position.x + contactLabelOffsetX.world + contactLabelOffsetX.pixels * pixelSize;
        const y = position.y + labelOffsetY;
        const width = markerSpace * pixelSize + ctx.measureText(label.toUpperCase()).width;
        const relationship = getDisplayRelationship(object, viewer);

        ctx.fillStyle = backgroundColor;
        ctx.fillRect(x - 3 * pixelSize, y - fontSize * 0.7 * pixelSize, width + 6 * pixelSize, fontSize * 1.4 * pixelSize);

        ctx.fillStyle = getColors(relationship)[1];
        traceRelationshipMarker(ctx, relationship, x + markerSize / 2 * pixelSize, y, markerSize / 2 * pixelSize);
        ctx.fill();
        ctx.fillText(label.toUpperCase(), x + markerSpace * pixelSize, y);
    }

    ctx.restore();
}
