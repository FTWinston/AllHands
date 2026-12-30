import { ScrollArea } from '@base-ui/react/scroll-area';
import { FC, JSX, PropsWithChildren, useRef, useCallback, useEffect } from 'react';
import { default as BackIcon } from '../icons/chevron-back.svg?react';
import { default as ForwardIcon } from '../icons/chevron-forward.svg?react';
import { classNames } from '../utils/classNames';
import styles from './HorizontalScroll.module.css';

/** Something out of view that needs looking at. */
export type ScrollAlert = {
    /** Which of the things in the scrolling area it is. */
    index: number;
    /** Names the button that goes to it, such as "Previous target with Lock on you". */
    label: string;
};

export type Props = PropsWithChildren<{
    className?: string;
    contentClassName?: string;
    contentRender?: JSX.Element;
    snap?: boolean;
    /** Names the scrolling area, which the keyboard can focus and scroll. */
    ariaLabel?: string;
    /** What each thing in it is, such as "target". When given, buttons at the sides step between them, for anyone who can't easily swipe. */
    itemName?: string;
    /** Turns the button on that side into a red tab, which goes straight to what needs looking at rather than to the next thing. Only for something out of view on that side. */
    previousAlert?: ScrollAlert;
    nextAlert?: ScrollAlert;
    /**
     * Optional callback that receives the horizontal scroll fraction (0-1) of the Viewport, whenever it scrolls or this is rendered.
     * The same fraction can be given again, as what it means depends on how much there is to scroll through.
     */
    onScrollFractionChange?: (fraction: number) => void;
}>;

/** How soon after one step another counts as following on from it, as the first may still be scrolling. */
const quickStepDuration = 500;

export const HorizontalScroll: FC<Props> = (props) => {
    const { onScrollFractionChange, itemName, previousAlert, nextAlert } = props;
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const lastStep = useRef({ left: 0, time: -Infinity });

    const handleScroll = useCallback(() => {
        if (!onScrollFractionChange || !viewportRef.current) {
            return;
        }
        const { scrollLeft, scrollWidth, clientWidth } = viewportRef.current;
        const maxScroll = scrollWidth - clientWidth;
        const fraction = maxScroll > 0 ? scrollLeft / maxScroll : 0;
        onScrollFractionChange(fraction);
    }, [onScrollFractionChange]);

    useEffect(() => {
        if (!onScrollFractionChange || !viewportRef.current) {
            return;
        }

        handleScroll();
    }, [onScrollFractionChange, handleScroll]);

    /** Scroll one thing along, or straight to one that needs looking at. */
    const step = (direction: 1 | -1, time: number, alert?: ScrollAlert) => {
        const viewport = viewportRef.current;
        const [first, second] = viewport?.firstElementChild?.children ?? [];
        if (!viewport || !second) {
            return;
        }

        const itemWidth = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
        const maxScroll = viewport.scrollWidth - viewport.clientWidth;
        const from = time - lastStep.current.time < quickStepDuration ? lastStep.current.left : viewport.scrollLeft;
        const left = Math.max(0, Math.min(maxScroll, alert ? alert.index * itemWidth : from + direction * itemWidth));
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
                    <button
                        type="button"
                        className={classNames(styles.step, styles.previous, previousAlert ? styles.alert : undefined)}
                        aria-label={previousAlert?.label ?? `Previous ${itemName}`}
                        onClick={event => step(-1, event.timeStamp, previousAlert)}
                    >
                        <BackIcon aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className={classNames(styles.step, styles.next, nextAlert ? styles.alert : undefined)}
                        aria-label={nextAlert?.label ?? `Next ${itemName}`}
                        onClick={event => step(1, event.timeStamp, nextAlert)}
                    >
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
