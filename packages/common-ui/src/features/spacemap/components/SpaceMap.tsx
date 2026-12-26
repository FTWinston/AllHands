import { GameObjectInfo, RelationshipViewer } from 'common-data/features/space/types/GameObjectInfo';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { CSSProperties, forwardRef } from 'react';
import { Canvas } from '../../../components/Canvas';
import { useTimeProvider } from '../../../hooks/useTimeProvider';
import { drawFunction, drawMap } from '../utils/drawMap';
import type { ShipMapStyle } from '../../../objects/mapSvg';

type Props = {
    className?: string;
    /** Says what the map is of, for anyone who can't see it. */
    ariaLabel?: string;
    style?: CSSProperties;
    /** What to draw. A function is called with the server time as each frame is drawn, which suits things that change every frame. */
    objects: Record<string, GameObjectInfo> | ((time: number) => Record<string, GameObjectInfo>);
    gridColor: string;
    /** The size of a hex cell, in CSS pixels. A function is called as each frame is drawn, after `objects` and before `center`, with the server time and the size of the map in CSS pixels. */
    cellRadius: number | ((time: number, bounds: DOMRect) => number);
    /** What to keep centered on. A function is called with the server time as each frame is drawn, which suits things that change every frame. */
    center: Vector2D | ((time: number) => Vector2D);
    /** Redraw every animation frame, rather than only when this re-renders. Combine with function values for `center` and `objects`, to animate without re-rendering. */
    animate?: boolean;
    /** Draw at the display's own resolution, with up to this many pixels altogether (see `Canvas`). */
    maxPixels?: number;
    viewer: RelationshipViewer;
    drawExtraForeground?: drawFunction;
    drawExtraBackground?: drawFunction;
    /** How to draw ship designs. Defaults to filled. */
    shipStyle?: ShipMapStyle;
    /** How much bigger than usual to write the labels that this draws itself, given the size of the map in CSS pixels. */
    labelScale?: (bounds: DOMRect) => number;
};

export const SpaceMap = forwardRef<HTMLCanvasElement, Props>((props, ref) => {
    const {
        className,
        ariaLabel,
        style,
        objects,
        gridColor,
        cellRadius,
        center,
        viewer,
        drawExtraForeground,
        drawExtraBackground,
        shipStyle,
        labelScale,
        animate,
        maxPixels,
    } = props;

    const timeProvider = useTimeProvider();

    const draw = (ctx: CanvasRenderingContext2D, bounds: DOMRect, pixelRatio: number) => {
        const currentTime = timeProvider.getServerTime();
        const frameObjects = typeof objects === 'function' ? objects(currentTime) : objects;
        const frameCellRadius = typeof cellRadius === 'function' ? cellRadius(currentTime, bounds) : cellRadius;
        const frameCenter = typeof center === 'function' ? center(currentTime) : center;
        drawMap(ctx, bounds, gridColor, frameCellRadius, frameCenter, currentTime, Object.values(frameObjects), viewer, drawExtraBackground, drawExtraForeground, shipStyle, pixelRatio, labelScale?.(bounds));
    };

    return (
        <Canvas
            ref={ref}
            className={className}
            ariaLabel={ariaLabel}
            style={style}
            draw={draw}
            animate={animate}
            maxPixels={maxPixels}
        />
    );
});
