import { ScrollArea } from '@base-ui/react/scroll-area';
import { FC, JSX, PropsWithChildren, useRef, useCallback, useEffect } from 'react';
import { default as BackIcon } from '../icons/chevron-back.svg?react';
import { default as ForwardIcon } from '../icons/chevron-forward.svg?react';
import { classNames } from '../utils/classNames';
import styles from './HorizontalScroll.module.css';

export type Props = PropsWithChildren<{
    className?: string;
    contentClassName?: string;
    contentRender?: JSX.Element;
    snap?: boolean;
    /** Names the scrolling area, which the keyboard can focus and scroll. */
    ariaLabel?: string;
    /** What each thing in it is, such as "target". When given, buttons at the sides step between them, for anyone who can't easily swipe. */
    itemName?: string;
    /**
     * Optional callback that receives the horizontal scroll fraction (0-1) of the Viewport.
     */
    onScrollFractionChange?: (fraction: number) => void;
}>;

/** How soon after one step another counts as following on from it, as the first may still be scrolling. */
const quickStepDuration = 500;

export const HorizontalScroll: FC<Props> = (props) => {
    const { onScrollFractionChange, itemName } = props;
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const lastFraction = useRef<number | null>(null);
    const lastStep = useRef({ left: 0, time: -Infinity });

    const handleScroll = useCallback(() => {
        if (!onScrollFractionChange || !viewportRef.current) {
            return;
        }
        const { scrollLeft, scrollWidth, clientWidth } = viewportRef.current;
        const maxScroll = scrollWidth - clientWidth;
        const fraction = maxScroll > 0 ? scrollLeft / maxScroll : 0;
        // Only call if changed
        if (lastFraction.current !== fraction) {
            lastFraction.current = fraction;
            onScrollFractionChange(fraction);
        }
    }, [onScrollFractionChange]);

    useEffect(() => {
        if (!onScrollFractionChange || !viewportRef.current) {
            return;
        }

        handleScroll();
    }, [onScrollFractionChange, handleScroll]);

    const step = (direction: 1 | -1, time: number) => {
        const viewport = viewportRef.current;
        const [first, second] = viewport?.firstElementChild?.children ?? [];
        if (!viewport || !second) {
            return;
        }

        const itemWidth = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
        const maxScroll = viewport.scrollWidth - viewport.clientWidth;
        const from = time - lastStep.current.time < quickStepDuration ? lastStep.current.left : viewport.scrollLeft;
        const left = Math.max(0, Math.min(maxScroll, from + direction * itemWidth));
        lastStep.current = { left, time };

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        viewport.scrollTo({ left, behavior: reducedMotion ? 'instant' : 'smooth' });

        // The button pressed is about to be hidden, so the keyboard carries on from what it scrolled.
        if (left < 1 || left > maxScroll - 1) {
            viewport.focus({ preventScroll: true });
        }
    };

    return (
        <ScrollArea.Root className={classNames(styles.root, props.className)}>
            {itemName && (
                <>
                    <button type="button" className={classNames(styles.step, styles.previous)} aria-label={`Previous ${itemName}`} onClick={event => step(-1, event.timeStamp)}>
                        <BackIcon aria-hidden="true" />
                    </button>
                    <button type="button" className={classNames(styles.step, styles.next)} aria-label={`Next ${itemName}`} onClick={event => step(1, event.timeStamp)}>
                        <ForwardIcon aria-hidden="true" />
                    </button>
                </>
            )}
            <ScrollArea.Viewport
                className={classNames(styles.viewport, props.snap ? styles.snapViewport : undefined)}
                ref={viewportRef}
                onScroll={handleScroll}
                role={props.ariaLabel ? 'group' : 'presentation'}
                aria-label={props.ariaLabel}
            >
                <ScrollArea.Content
                    className={classNames(styles.content, props.contentClassName)}
                    // It's a presentational div by default, but something like a list needs its own role.
                    role={props.contentRender ? undefined : 'presentation'}
                    render={props.contentRender}
                >
                    {props.children}
                </ScrollArea.Content>
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar className={styles.scrollbar} orientation="horizontal">
                <ScrollArea.Thumb className={styles.thumb} />
            </ScrollArea.Scrollbar>
        </ScrollArea.Root>
    );
};
