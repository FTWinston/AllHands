import { useLayoutEffect } from 'react';

/** Marks what stays usable whatever covers the rest of the screen, such as the button that resumes a paused game. */
export const alwaysUsable = { 'data-always-usable': '' };

/** How many things on screen want each element to be inert, as one can open over another. */
const inertCounts = new Map<HTMLElement, number>();

const changeInert = (element: HTMLElement, change: 1 | -1) => {
    const count = (inertCounts.get(element) ?? 0) + change;

    if (count > 0) {
        inertCounts.set(element, count);
    }
    else {
        inertCounts.delete(element);
    }

    element.inert = count > 0;
};

/** Whether it's inert for some other reason, such as a hand that's off the screen, which must outlast whatever covers it. */
const isInertAnyway = (element: HTMLElement) => element.inert && !inertCounts.has(element);

/** Everything on the page that neither is, holds, nor is in any of the elements to keep. */
const getEverythingBut = (kept: Element[], within: Element = document.body): HTMLElement[] =>
    [...within.children].flatMap((element) => {
        if (kept.includes(element) || !(element instanceof HTMLElement) || isInertAnyway(element)) {
            return [];
        }

        return kept.some(keep => element.contains(keep)) ? getEverythingBut(kept, element) : [element];
    });

/**
 * While something covers the screen, stops everything behind it from being focused, pressed, or read by a screen reader.
 *
 * The `dialog` element's `showModal` does the same, but leaves nothing else usable, including anything that opens over it,
 * and isn't confined to the upright frame that these screens are laid out in.
 * @param cover What covers the screen, while it does.
 * @param alsoKeep A selector for whatever else stays usable, other than anything that's `alwaysUsable`.
 */
export function useInertBehind(cover: HTMLElement | null, alsoKeep?: string) {
    useLayoutEffect(() => {
        if (!cover) {
            return;
        }

        const selector = ['[data-always-usable]', alsoKeep].filter(Boolean).join(', ');
        const behind = getEverythingBut([cover, ...document.querySelectorAll(selector)]);

        behind.forEach(element => changeInert(element, 1));
        return () => behind.forEach(element => changeInert(element, -1));
    }, [cover, alsoKeep]);
}
