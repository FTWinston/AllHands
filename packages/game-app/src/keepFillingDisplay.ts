import { screen, type BrowserWindow, type Rectangle } from 'electron';

/** How long Electron is given to fit the window to its display by itself. */
const settleDelay = 200;

const isSameRectangle = (a: Rectangle, b: Rectangle) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** Has a fullscreen window go on filling its display when that changes size. Electron only does that some of the time, and otherwise leaves some of the window off the edge, or some of the display uncovered. */
export function keepFillingDisplay(window: BrowserWindow) {
    let settling: ReturnType<typeof setTimeout> | undefined;

    const fillDisplay = () => {
        const { bounds } = screen.getDisplayMatching(window.getBounds());

        if (window.isFullScreen() && !isSameRectangle(window.getBounds(), bounds)) {
            window.setBounds(bounds);
        }
    };

    const settle = () => {
        clearTimeout(settling);
        settling = setTimeout(fillDisplay, settleDelay);
    };

    screen.on('display-metrics-changed', settle);

    window.on('closed', () => {
        clearTimeout(settling);
        screen.off('display-metrics-changed', settle);
    });
}
