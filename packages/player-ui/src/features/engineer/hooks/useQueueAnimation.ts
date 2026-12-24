import { RefObject, useLayoutEffect, useRef } from 'react';

/** In ms. Only just over before the next draw at the reactor's highest power, when there's one every 250ms. */
export const duration = 240;

/** A much stronger ease-in-out than the built-in one, so each move is a distinct step, even though it's quick. */
export const easing = 'cubic-bezier(0.8, 0, 0.2, 1)';

/** Marks a copy of an item that has left the row, while it slides away. */
const leavingAttribute = 'data-leaving';

/**
 * When the items in a row of equal widths change position, slide them there from where they were, unless reduced motion is preferred.
 * New ones slide in from the end of the row. Ones that leave slide off whichever end they were at, fading out.
 *
 * @param rowRef The row, whose children are the items. It should be positioned, and clip whatever is beyond its ends.
 * @param itemIds The ids of the items, in the order they're displayed.
 */
export function useQueueAnimation(rowRef: RefObject<HTMLElement | null>, itemIds: readonly number[]) {
    const previousItems = useRef<Map<number, HTMLElement> | null>(null);
    const order = itemIds.join();

    useLayoutEffect(() => {
        const row = rowRef.current;
        if (!row) {
            return;
        }

        // Any still leaving from last time are out of time.
        for (const leaving of row.querySelectorAll(`[${leavingAttribute}]`)) {
            leaving.remove();
        }

        const elements = [...row.children] as HTMLElement[];
        const previous = previousItems.current;
        previousItems.current = new Map(itemIds.map((id, index) => [id, elements[index]]));

        if (!previous || elements.length === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        const previousIds = [...previous.keys()];
        const spacing = elements.length > 1 ? elements[1].offsetLeft - elements[0].offsetLeft : row.offsetWidth;

        for (const [index, element] of elements.entries()) {
            const previousIndex = previousIds.indexOf(itemIds[index]);
            const distance = (previousIndex === -1 ? elements.length : previousIndex) - index;

            if (distance !== 0) {
                element.animate([{ transform: `translateX(${distance * spacing}px)` }, { transform: 'none' }], { duration, easing });
            }
        }

        // Those ahead of every item that's staying leave from the front, and the rest are pushed off the end. Each end's move together, as far as it takes for all of them to be gone.
        const firstStaying = previousIds.findIndex(id => itemIds.includes(id));
        const isLeavingFront = (index: number) => firstStaying === -1 || index < firstStaying;
        const leavingIndices = [...previousIds.keys()].filter(index => !itemIds.includes(previousIds[index]));
        const frontCount = leavingIndices.filter(isLeavingFront).length;
        const endCount = leavingIndices.length - frontCount;

        for (const index of leavingIndices) {
            const places = isLeavingFront(index) ? -frontCount : endCount;
            animateLeaving(row, previous.get(previousIds[index])!, elements[0], index * spacing, places * spacing);
        }
    // The ids are a new array each time, so this goes by what's in it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rowRef, order]);
}

/** React has already taken the item out of the row, so a copy of it is put back for as long as it takes to slide away, positioned over the row so the others can take its place. */
function animateLeaving(row: HTMLElement, removed: HTMLElement, size: HTMLElement, left: number, distance: number) {
    const copy = removed.cloneNode(true) as HTMLElement;
    copy.setAttribute(leavingAttribute, '');
    Object.assign(copy.style, {
        position: 'absolute',
        top: '0',
        left: `${left}px`,
        width: `${size.offsetWidth}px`,
        height: `${size.offsetHeight}px`,
    });
    row.appendChild(copy);

    const animation = copy.animate(
        [{ transform: 'none', opacity: 1 }, { transform: `translateX(${distance}px)`, opacity: 0 }],
        { duration, easing, fill: 'forwards' }
    );
    animation.addEventListener('finish', () => copy.remove());
}
