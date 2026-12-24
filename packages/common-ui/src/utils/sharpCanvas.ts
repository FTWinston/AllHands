/**
 * The size for a canvas to be, in its own pixels, for it to look sharp when displayed at the given size in CSS pixels.
 * That's as many as the display has there, unless that's more than `maxPixels` altogether. It's then as many as that allows, in the same proportions.
 * It never has less than one for each CSS pixel. `pixelRatio` is how many that is, along each side.
 */
export function getSharpCanvasSize(cssWidth: number, cssHeight: number, displayPixelRatio: number, maxPixels: number) {
    const maxPixelRatio = Math.sqrt(maxPixels / (cssWidth * cssHeight));
    const pixelRatio = Math.max(1, Math.min(displayPixelRatio, maxPixelRatio));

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
