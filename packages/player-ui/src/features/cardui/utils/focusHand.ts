/** Focuses the hand of cards, for when what had focus has gone, so that a keyboard carries on from there rather than from the top of the page. */
export const focusHand = () => document.querySelector<HTMLElement>('[data-card-hand]')?.focus({ preventScroll: true });
