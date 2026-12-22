import { ComponentPropsWithoutRef, ElementType, ReactNode, useCallback, useLayoutEffect, useRef } from 'react';
import styles from './RestrictedHeightText.module.css';

type Props<T extends ElementType> = {
    as?: T;
    className?: string;
    /** Also shrink until no word is wider than the container, e.g. a long word in a narrow space. */
    fitWidth?: boolean;
    children: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, 'as' | 'className' | 'children'>;

/**
 * Renders children inside a height-constrained container, binary-searching for the
 * largest font-size (≤ 1em relative to the container's inherited font-size) at which
 * the content fits without overflow.
 *
 * Font-size is applied to an inner wrapper, NOT the container itself, so that an
 * em-based container height (e.g. `height: 5em`) is not affected by the scaling.
 *
 * The font-size is applied imperatively (directly on the DOM node) rather than via
 * React state/style, so it is always in sync with the measurement even when the
 * computed value doesn't change between renders (which would otherwise cause React
 * to skip re-applying the style, leaving a stale value from mid-measurement).
 *
 * The binary search runs inside useLayoutEffect — synchronously before the browser
 * paints — so there is no visible intermediate state.
 */
export const RestrictedHeightText = <T extends ElementType = 'div'>({ as, className, fitWidth, children }: Props<T>) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);

    // What was last measured, to tell whether it needs measuring again.
    const measured = useRef<{ content: string; width: number; height: number; fitWidth: boolean } | null>(null);

    const fit = useCallback(() => {
        const container = containerRef.current;
        const inner = innerRef.current;
        if (!container || !inner) return;

        const containerHeight = container.clientHeight;
        const containerWidth = container.clientWidth;
        measured.current = { content: inner.innerHTML, width: containerWidth, height: containerHeight, fitWidth: !!fitWidth };

        const fits = () => inner.scrollHeight <= containerHeight && (!fitWidth || inner.scrollWidth <= containerWidth);

        // Reset to full size before measuring — a stale, previously-computed
        // shrunk font-size could still be applied from an earlier run, which
        // would make the content appear to fit when it wouldn't at full size.
        inner.style.fontSize = '';

        if (fits()) {
            return;
        }

        let lo = 0, hi = 1;
        for (let i = 0; i < 10; i++) {
            const mid = (lo + hi) / 2;
            inner.style.fontSize = `${mid}em`;
            if (fits()) {
                lo = mid;
            } else {
                hi = mid;
            }
        }
        inner.style.fontSize = `${lo}em`;
    }, [fitWidth]);

    // Every measurement makes the browser lay the page out again, and `children` is usually a new object on every render,
    // so only measure when what was actually rendered has changed. Comparing the content doesn't need any layout.
    useLayoutEffect(() => {
        const last = measured.current;
        if (last?.content !== innerRef.current?.innerHTML || last?.fitWidth !== !!fitWidth) {
            fit();
        }
    }, [children, fitWidth, fit]);

    // What fits changes if the container is resized, or once a web font has loaded, as text in the fallback font that was measured is a different size.
    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        // This is also called as soon as it starts observing, when nothing has been resized.
        const resizeObserver = new ResizeObserver(() => {
            if (measured.current?.width !== container.clientWidth || measured.current.height !== container.clientHeight) {
                fit();
            }
        });
        resizeObserver.observe(container);
        document.fonts.addEventListener('loadingdone', fit);

        return () => {
            resizeObserver.disconnect();
            document.fonts.removeEventListener('loadingdone', fit);
        };
    }, [fit]);

    const OuterElement = (as ?? 'div') as ElementType;

    return (
        <OuterElement ref={containerRef} className={className}>
            <div ref={innerRef} className={styles.inner}>
                {children}
            </div>
        </OuterElement>
    );
};
