import { screen, type BrowserWindow, type Rectangle } from 'electron';

/** How long Electron is given to fit the window to its display by itself. */
export const fitDelay = 200;

const isSameRectangle = (a: Rectangle, b: Rectangle) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/**
 * Has a fullscreen window go on filling its display when that changes size. Electron only does that some of the time, and otherwise leaves some of the window off the edge, or some of the display uncovered.
 * Calls `onSettled` after any change to the displays, or to where the window is, once the window fits. That's all this does if the operating system `fitsByItself`.
 */
export function keepFillingDisplay(window: BrowserWindow, onSettled: () => void, { fitsByItself = false } = {}) {
    let displayId = screen.getDisplayMatching(window.getBounds()).id;
    let haveDisplaysChanged = false;
    let settling: ReturnType<typeof setTimeout> | undefined;

    const fillDisplay = () => {
        if (window.isMinimized()) {
            // It isn't on any display until it's restored.
            return;
        }

        // When a display shrinks, those beside it move up to it, so the window can be mostly on one of those by now. It belongs where it was, unless that's been unplugged.
        const previous = haveDisplaysChanged ? screen.getAllDisplays().find(({ id }) => id === displayId) : undefined;
        const { id, bounds } = previous ?? screen.getDisplayMatching(window.getBounds());
        displayId = id;
        haveDisplaysChanged = false;

        if (!fitsByItself && window.isFullScreen() && !isSameRectangle(window.getBounds(), bounds)) {
            window.setBounds(bounds);
        }

        onSettled();
    };

    const settle = () => {
        clearTimeout(settling);
        settling = setTimeout(fillDisplay, fitDelay);
    };

    const onDisplaysChanged = () => {
        haveDisplaysChanged = true;
        settle();
    };

    screen.on('display-metrics-changed', onDisplaysChanged);
    screen.on('display-added', onDisplaysChanged);
    screen.on('display-removed', onDisplaysChanged);
    window.on('move', settle);
    window.on('restore', settle);

    window.on('closed', () => {
        clearTimeout(settling);
        screen.off('display-metrics-changed', onDisplaysChanged);
        screen.off('display-added', onDisplaysChanged);
        screen.off('display-removed', onDisplaysChanged);
    });
}
