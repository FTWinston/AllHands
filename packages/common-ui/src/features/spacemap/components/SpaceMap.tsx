import { GameObjectInfo, RelationshipViewer } from 'common-data/features/space/types/GameObjectInfo';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { CSSProperties, forwardRef } from 'react';
import { Canvas } from '../../../components/Canvas';
import { useTimeProvider } from '../../../hooks/useTimeProvider';
import { drawFunction, drawMap } from '../utils/drawMap';
import type { ShipMapStyle } from '../../../objects/mapSvg';
import type { CanvasResolution } from '../../../utils/sharpCanvas';

type Props = {
    className?: string;
    /** Says what the map is of, for anyone who can't see it. */
    ariaLabel?: string;
    style?: CSSProperties;
    /** What to draw. A function is called with the server time as each frame is drawn, which suits things that change every frame. */
    objects: Record<string, GameObjectInfo> | ((time: number) => Record<string, GameObjectInfo>);
    gridColor: string;
    cellRadius: number;
    /** What to keep centered on. A function is called with the server time as each frame is drawn, which suits things that change every frame. */
    center: Vector2D | ((time: number) => Vector2D);
    /** Redraw every animation frame, rather than only when this re-renders. Combine with function values for `center` and `objects`, to animate without re-rendering. */
    animate?: boolean;
    /** Draw at the display's own resolution, within these limits (see `Canvas`). */
    resolution?: CanvasResolution;
    viewer: RelationshipViewer;
    drawExtraForeground?: drawFunction;
    drawExtraBackground?: drawFunction;
    /** How to draw ship designs. Defaults to filled. */
    shipStyle?: ShipMapStyle;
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
        animate,
        resolution,
    } = props;

    const timeProvider = useTimeProvider();

    const draw = (ctx: CanvasRenderingContext2D, bounds: DOMRect, pixelRatio: number) => {
        const currentTime = timeProvider.getServerTime();
        const frameObjects = typeof objects === 'function' ? objects(currentTime) : objects;
        const frameCenter = typeof center === 'function' ? center(currentTime) : center;
        drawMap(ctx, bounds, gridColor, cellRadius, frameCenter, currentTime, Object.values(frameObjects), viewer, drawExtraBackground, drawExtraForeground, shipStyle, pixelRatio);
    };

    return (
        <Canvas
            ref={ref}
            className={className}
            ariaLabel={ariaLabel}
            style={style}
            draw={draw}
            animate={animate}
            resolution={resolution}
        />
    );
});
