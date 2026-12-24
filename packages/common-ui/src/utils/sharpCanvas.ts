/** Limits how many pixels a canvas is drawn with, for one that would otherwise have as many as the display does. */
export type CanvasResolution = {
    /** The most that it has altogether. */
    maxPixels: number;
    /** It has at least this many for each CSS pixel, along each side, even if that's more than `maxPixels` altogether. */
    minPixelRatio: number;
};

/**
 * The size for a canvas to be, in its own pixels, for it to look sharp when displayed at the given size in CSS pixels.
 * That's as many as the display has there, unless that's more than its resolution allows. It's then as many as that does, in the same proportions.
 * `pixelRatio` is how many that is for each CSS pixel, along each side.
 */
export function getSharpCanvasSize(cssWidth: number, cssHeight: number, displayPixelRatio: number, { maxPixels, minPixelRatio }: CanvasResolution) {
    const maxPixelRatio = Math.sqrt(maxPixels / (cssWidth * cssHeight));
    const pixelRatio = Math.max(minPixelRatio, Math.min(displayPixelRatio, maxPixelRatio));

    return {
        width: Math.round(cssWidth * pixelRatio),
        height: Math.round(cssHeight * pixelRatio),
        pixelRatio,
    };
}

/**
 * Call a function whenever `window.devicePixelRatio` changes, as it does when the window moves to a display with different scaling, or its zoom changes.
 * What's on the page doesn't always change size when that happens, so watching for that isn't enough. Returns a function that stops this.
 */
export function watchPixelRatio(onChange: () => void) {
    let query: MediaQueryList;

    // A query is only for one ratio, so each time it changes, this needs another.
    const watch = () => {
        query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
        query.addEventListener('change', handleChange, { once: true });
    };

    const handleChange = () => {
        watch();
        onChange();
    };

    watch();

    return () => query.removeEventListener('change', handleChange);
}
