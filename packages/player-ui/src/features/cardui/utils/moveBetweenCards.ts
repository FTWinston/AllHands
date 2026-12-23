import type { KeyboardEvent } from 'react';

const steps: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

/**
 * Has the left and right arrow keys move between the cards in an element, going around from one end to the other.
 * Tab moves between them as well, but it stops at each card's buttons on the way.
 */
export function moveBetweenCards(event: KeyboardEvent<HTMLElement>) {
    const step = steps[event.key];
    // With a modifier, they're the browser's own shortcuts.
    if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
    }

    const cards = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-card]:not([data-just-played])')].filter(card => !card.closest('[inert]'));
    if (cards.length === 0) {
        return;
    }

    event.preventDefault();

    // A card's buttons are beside it. If none has focus, start from whichever end is being moved away from.
    const current = cards.findIndex(card => card.parentElement?.contains(document.activeElement));
    const next = current === -1 ? (step > 0 ? 0 : cards.length - 1) : (current + step + cards.length) % cards.length;
    cards[next].focus();
}
