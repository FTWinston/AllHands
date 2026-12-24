import { useRef, useEffect, forwardRef, useState, CSSProperties, useLayoutEffect, PropsWithChildren, RefObject } from 'react';
import { classNames } from '../utils/classNames';
import { getSharpCanvasSize, watchPixelRatio, type CanvasResolution } from '../utils/sharpCanvas';
import styles from './Canvas.module.css';

type Props = {
    className?: string;
    /** Says what the picture is, for anyone who can't see it. */
    ariaLabel?: string;
    style?: CSSProperties;
    animate?: boolean;
    /**
     * Draw this at the display's own resolution, within these limits, so that it's sharp on one that has several pixels for each CSS pixel.
     * Otherwise, it has one for each CSS pixel, however many the display has. This should be a constant, as the canvas is sized again whenever it changes.
     */
    resolution?: CanvasResolution;
    boundsChanged?: (bounds: DOMRect) => void;
    /** The context is in CSS pixels, as `bounds` is. `pixelRatio` is how many of the canvas's own pixels there are to each of those, for anything that has to work in them. */
    draw: (context: CanvasRenderingContext2D, bounds: DOMRect, pixelRatio: number) => void;
};

/** What there is to draw on: its size in CSS pixels, and how many of the canvas's own pixels there are to each of those. */
type View = { bounds: DOMRect; pixelRatio: number };

const defaultView: View = { bounds: new DOMRect(0, 0, 1, 1), pixelRatio: 1 };

export const Canvas = forwardRef<HTMLCanvasElement, PropsWithChildren<Props>>((props, ref) => {
    const outerRef = useRef<HTMLDivElement>(null);
    let canvasRef = useRef<HTMLCanvasElement>(null);

    if (ref) {
        canvasRef = ref as RefObject<HTMLCanvasElement>;
    }

    const [view, setView] = useState(defaultView);

    /** The same, but up to date with the canvas even before this has re-rendered, as a frame drawn in between would otherwise be the wrong size. */
    const latestView = useRef(view);

    const [context, setContext] = useState<CanvasRenderingContext2D>();

    const {
        className,
        ariaLabel,
        style,
        animate,
        resolution,
        boundsChanged,
        draw,
    } = props;

    /** Whether the last frame couldn't be drawn. */
    const isFailing = useRef(false);

    useLayoutEffect(
        () => {
            if (!context) {
                setContext(canvasRef.current?.getContext('2d') ?? undefined);
                return;
            }

            let identifier: number | undefined;

            const performDraw = () => {
                identifier = undefined;

                if (isFailing.current) {
                    // That frame may have been cut short before it restored everything it saved. Setting the size clears all of that, and unlike `context.reset()`, works on older iPhones.
                    const { width } = context.canvas;
                    context.canvas.width = width;
                }

                const { bounds, pixelRatio } = latestView.current;

                context.save();

                context.clearRect(0, 0, context.canvas.width, context.canvas.height);
                context.scale(pixelRatio, pixelRatio);
                context.translate(-bounds.x, -bounds.y);

                try {
                    draw(context, bounds, pixelRatio);
                    isFailing.current = false;
                } catch (error) {
                    if (!animate) {
                        // This is part of rendering, so an error boundary will show it.
                        throw error;
                    }

                    // Later frames might be fine, so carry on. If they aren't, once is enough to say so.
                    if (!isFailing.current) {
                        console.error('Error while drawing:', error);
                    }

                    isFailing.current = true;
                }

                context.restore();

                if (animate) {
                    identifier = requestAnimationFrame(performDraw);
                }
            };

            if (animate) {
                identifier = requestAnimationFrame(performDraw);
            } else {
                performDraw();
            }

            return () => {
                if (identifier !== undefined) {
                    cancelAnimationFrame(identifier);
                }
            };
        },
        [draw, animate, context, view]
    );

    const [displaySizeStyle, setDisplaySizeStyle] = useState<CSSProperties>();

    useEffect(
        () => {
            const display = canvasRef.current;
            const outer = outerRef.current;

            if (!display || !outer) {
                return;
            }

            const updateCanvasSize = () => {
                const displayWidth = outer.clientWidth;
                const displayHeight = outer.clientHeight;

                const { width, height, pixelRatio } = resolution === undefined
                    ? { width: displayWidth, height: displayHeight, pixelRatio: 1 }
                    : getSharpCanvasSize(displayWidth, displayHeight, window.devicePixelRatio, resolution);

                // Zooming a window can leave it with just as many pixels, but a different ratio.
                if (display.width !== width || display.height !== height || latestView.current.pixelRatio !== pixelRatio) {
                    display.width = width;
                    display.height = height;

                    setDisplaySizeStyle({
                        width: `${displayWidth}px`,
                        height: `${displayHeight}px`,
                    });

                    const bounds = new DOMRect(
                        0,
                        0,
                        displayWidth,
                        displayHeight
                    );

                    boundsChanged?.(bounds);

                    latestView.current = { bounds, pixelRatio };
                    setView(latestView.current);
                }
            };

            updateCanvasSize();

            const resizeObserver = new ResizeObserver(() => updateCanvasSize());
            resizeObserver.observe(outer);

            const stopWatchingPixelRatio = resolution === undefined ? undefined : watchPixelRatio(updateCanvasSize);

            return () => {
                resizeObserver.disconnect();
                stopWatchingPixelRatio?.();
            };
        },
        [boundsChanged, resolution]
    );

    return (
        <div
            className={classNames(styles.root, className)}
            style={style}
            ref={outerRef}
        >
            <canvas
                className={styles.display}
                role={ariaLabel ? 'img' : undefined}
                aria-label={ariaLabel}
                style={displaySizeStyle}
                ref={canvasRef}
            />
            {props.children}
        </div>
    );
});
