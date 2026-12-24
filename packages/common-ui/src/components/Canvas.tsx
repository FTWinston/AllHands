import { useRef, useEffect, forwardRef, useState, CSSProperties, useLayoutEffect, PropsWithChildren, RefObject } from 'react';
import { classNames } from '../utils/classNames';
import styles from './Canvas.module.css';

type Props = {
    className?: string;
    /** Says what the picture is, for anyone who can't see it. */
    ariaLabel?: string;
    style?: CSSProperties;
    animate?: boolean;
    boundsChanged?: (bounds: DOMRect) => void;
    draw: (context: CanvasRenderingContext2D, bounds: DOMRect) => void;
};

const defaultBounds = new DOMRect(0, 0, 1, 1);

export const Canvas = forwardRef<HTMLCanvasElement, PropsWithChildren<Props>>((props, ref) => {
    const outerRef = useRef<HTMLDivElement>(null);
    let canvasRef = useRef<HTMLCanvasElement>(null);

    if (ref) {
        canvasRef = ref as RefObject<HTMLCanvasElement>;
    }

    const [bounds, setBounds] = useState<DOMRect>(defaultBounds);

    const [context, setContext] = useState<CanvasRenderingContext2D>();

    const {
        className,
        ariaLabel,
        style,
        animate,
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

                context.save();

                context.translate(-bounds.x, -bounds.y);
                context.clearRect(bounds.x, bounds.y, bounds.width, bounds.height);

                try {
                    draw(context, bounds);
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
        [draw, animate, context, bounds]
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

                if (display.width !== displayWidth || display.height !== displayHeight) {
                    display.width = displayWidth;
                    display.height = displayHeight;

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

                    setBounds(bounds);
                }
            };

            updateCanvasSize();

            const resizeObserver = new ResizeObserver(() => updateCanvasSize());
            resizeObserver.observe(outer);

            return () => resizeObserver.disconnect();
        },
        [boundsChanged]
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
