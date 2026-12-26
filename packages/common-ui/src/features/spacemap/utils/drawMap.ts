import { GameObjectInfo, RelationshipViewer } from 'common-data/features/space/types/GameObjectInfo';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { getDisplayRelationship } from 'common-data/features/space/utils/getDisplayRelationship';
import { interpolatePosition } from 'common-data/features/space/utils/interpolate';
import { scaleToRange } from 'common-data/utils/scaleToRange';
import { Rectangle } from '../types/Rectangle';
import { drawHexGrid } from './drawHexGrid';
import { drawGhostLabel, drawGhostObject, drawObject } from './drawObject';
import type { ShipMapStyle } from '../../../objects/mapSvg';

/**
 * The context is in world units, as `bounds` is, and `pixelSize` is how big a CSS pixel is in those.
 * `pixelRatio` is how many of the canvas's own pixels there are to each CSS pixel, for anything that has to work in them.
 */
export type drawFunction = (context: CanvasRenderingContext2D, bounds: Rectangle, pixelSize: number, pixelRatio: number) => void;

function getViewWorldBounds(viewBounds: DOMRect, cellRadius: number, worldCenter: Vector2D): Rectangle {
    const width = viewBounds.width / cellRadius;
    const height = viewBounds.height / cellRadius;

    return {
        x: worldCenter.x - width / 2,
        y: worldCenter.y - height / 2,
        width,
        height,
    };
}

function getGridAlpha(cellRadius: number): number {
    return scaleToRange(cellRadius, [16, 160], [0.5, 1]);
}

export function drawMap(
    ctx: CanvasRenderingContext2D,
    viewBounds: DOMRect,
    gridColor: string,
    cellRadius: number,
    center: Vector2D,
    currentTime: number,
    objects: Iterable<GameObjectInfo>,
    viewer: RelationshipViewer,
    drawExtraBackground?: drawFunction,
    drawExtraForeground?: drawFunction,
    shipStyle?: ShipMapStyle,
    pixelRatio = 1,
    /** How much bigger than usual to write labels. */
    labelScale = 1
) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const worldBounds = getViewWorldBounds(viewBounds, cellRadius, center);

    ctx.scale(cellRadius, cellRadius);
    const pixelSize = 1 / cellRadius;

    ctx.translate(-worldBounds.x, -worldBounds.y);

    drawExtraBackground?.(ctx, worldBounds, pixelSize, pixelRatio);

    ctx.globalAlpha = getGridAlpha(cellRadius);

    drawHexGrid(ctx, worldBounds, pixelSize, gridColor, pixelRatio);

    ctx.globalAlpha = 1;

    for (const obj of objects) {
        const position = interpolatePosition(obj.motion, currentTime);

        ctx.translate(position.x, position.y);
        ctx.rotate(-position.angle);

        const relationship = getDisplayRelationship(obj, viewer);

        if (obj.isSensorGhost) {
            drawGhostObject(ctx, obj.appearance, relationship, pixelSize, shipStyle);
        } else {
            drawObject(ctx, obj.appearance, relationship, shipStyle);
        }

        ctx.rotate(position.angle);

        if (obj.isSensorGhost) {
            drawGhostLabel(ctx, relationship, pixelSize * labelScale);
        }

        ctx.translate(-position.x, -position.y);
    }

    drawExtraForeground?.(ctx, worldBounds, pixelSize, pixelRatio);
}
