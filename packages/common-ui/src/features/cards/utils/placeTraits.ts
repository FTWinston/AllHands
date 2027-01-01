/** How close to the edge of the screen a card, or its trait descriptions, can get, in pixels. */
const margin = 4;

/** How much smaller to make trait descriptions at a time, while looking for the biggest size that fits. */
const sizeStep = 0.05;

/** The smallest that trait descriptions are ever made, next to their usual size, and the widest. */
const smallestSize = 0.5;
const widest = 1.4;

/** What moves when a card makes room for its trait descriptions: whatever it's in that's marked as doing so, which takes the card's buttons along with it. Nothing, for a card that isn't in one. */
export const getMover = (traits: HTMLElement) => traits.closest<HTMLElement>('[data-moves-aside]');

/** Call a function with an element where it will be once its transitions are done, however far through them it is. They then carry on from where they were. */
function measureSettled(element: HTMLElement, measure: () => void) {
    const transitions = element.getAnimations().map(animation => ({ animation, time: animation.currentTime }));

    for (const { animation, time } of transitions) {
        const end = animation.effect?.getComputedTiming().endTime;
        if (time !== null && typeof end === 'number') {
            // Just short of the end, as it'd be over if it got there.
            animation.currentTime = end - 0.01;
        }
    }

    measure();

    for (const { animation, time } of transitions) {
        if (time !== null) {
            animation.currentTime = time;
        }
    }
}

/**
 * Put a card's trait descriptions, which are a child of it, where there's room for them: to its right, or else its left, or else above it.
 * If they don't fit in any of those, the card moves over to the nearer side of the screen, and they go beside it, shrunk as much as they have to be to fit there.
 */
export function placeTraits(traits: HTMLElement) {
    const mover = getMover(traits);
    const card = traits.parentElement!;
    // How far it's already been moved is left out of where the card is, so that this can be done again at any time.
    const oldShift = parseFloat(mover?.style.translate ?? '') || 0;
    let shift = 0;

    const place = () => {
        // The body rather than the window, as that's what screens are confined to (see player-ui's frame.css).
        const screen = document.body.getBoundingClientRect();
        const cardBox = card.getBoundingClientRect();
        const cardLeft = cardBox.left - oldShift;
        const cardRight = cardBox.right - oldShift;
        // They're as zoomed in as the card is.
        const zoom = cardBox.width / card.offsetWidth;

        /** Move them by this much, and as much as it takes to keep them on the screen from top to bottom. */
        const moveBy = (x: number) => {
            const { top, bottom } = traits.getBoundingClientRect();
            const y = Math.max(screen.top + margin - top, Math.min(0, screen.bottom - margin - bottom));
            traits.style.translate = `${x / zoom}px ${y / zoom}px`;
        };

        traits.dataset.side = 'right';
        traits.style.translate = '';
        traits.style.width = '';
        traits.style.fontSize = '';
        const fullWidth = traits.offsetWidth * zoom;
        const gap = traits.getBoundingClientRect().left - cardBox.right;

        const fitsHeight = () => traits.getBoundingClientRect().height <= screen.height - margin * 2;
        const fitsRight = cardRight + gap + fullWidth <= screen.right;
        const fitsLeft = cardLeft - gap - fullWidth >= screen.left;

        if ((fitsRight || fitsLeft) && fitsHeight()) {
            traits.dataset.side = fitsRight ? 'right' : 'left';
            moveBy(0);
            return;
        }

        traits.dataset.side = 'above';
        const above = traits.getBoundingClientRect();

        // A card that can't move, and has no width beside it, has them cover some of its picture instead.
        if (above.top >= screen.top + margin || (!mover && !fitsRight && !fitsLeft)) {
            const left = above.left - oldShift;
            const right = above.right - oldShift;
            moveBy(Math.max(screen.left + margin - left, Math.min(0, screen.right - margin - right)));
            return;
        }

        let isOnLeft = fitsRight;
        let width = fullWidth;

        if (mover) {
            isOnLeft = (cardLeft + cardRight) / 2 <= (screen.left + screen.right) / 2;
            // Its power cost hangs off its left.
            const overhang = Math.max(0, ...[...card.children].filter(child => child !== traits).map(child => cardBox.left - child.getBoundingClientRect().left));
            shift = isOnLeft
                ? screen.left + margin + overhang - cardLeft
                : screen.right - margin - cardRight;

            const room = isOnLeft
                ? screen.right - margin - (cardRight + shift + gap)
                : cardLeft + shift - gap - (screen.left + margin);
            width = Math.min(room, fullWidth * widest);
        }

        traits.dataset.side = isOnLeft ? 'right' : 'left';
        traits.style.width = `${width / zoom}px`;

        // They're made no smaller than it takes: wrapping their text more keeps it bigger, if there's the height for that.
        for (let size = 1; size >= smallestSize; size -= sizeStep) {
            traits.style.fontSize = `${size}em`;

            if (fitsHeight() && [...traits.children].every(trait => trait.scrollWidth <= trait.clientWidth)) {
                break;
            }
        }

        moveBy(0);
    };

    if (!mover) {
        place();
        return;
    }

    measureSettled(mover, place);

    // Rounding isn't worth setting off again for.
    if (Math.abs(shift - oldShift) > 0.5) {
        mover.style.translate = shift === 0 ? '' : `${shift}px`;
    }
}
