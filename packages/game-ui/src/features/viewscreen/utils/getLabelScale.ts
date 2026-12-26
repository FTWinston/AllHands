/** The size of screen that the viewscreen's text is laid out for, in CSS pixels, as in the `min(1vw, 1.78vh)` that the rest of its text is sized by. */
const referenceWidth = 1600;
const referenceHeight = 900;

/** How much bigger to write labels on that size of screen than on a phone's map, as this is read from across a room. */
const referenceScale = 1.4;

/**
 * How much to scale up what's written beside ships by, so that it takes up as much of the viewscreen however big that is, as the rest of its text does.
 * It never gets smaller than on a phone's map, so can still be read in a small window. The view's size is in CSS pixels.
 */
export function getLabelScale(view: { width: number; height: number }): number {
    return Math.max(1, referenceScale * Math.min(view.width / referenceWidth, view.height / referenceHeight));
}
