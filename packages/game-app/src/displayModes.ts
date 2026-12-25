import type { Resolution } from 'common-data/types/ResolutionState';

/** One of the ways that a display can be driven. */
export type DisplayMode = Resolution & { refreshRate: number };

/** One of the ways that a Mac can drive a display. Everything's laid out in points, and on a Retina display, each is two pixels across. */
export type ScaledMode = DisplayMode & { pointWidth: number; pointHeight: number };

/** The menus and the viewscreen are laid out for at least this many pixels. */
const minWidth = 1280;
const minHeight = 720;

/** How different two shapes can be, for one to be shown on the other without looking stretched. Ultrawide displays' own resolutions differ by almost 1%. */
const shapeTolerance = 0.01;

export const isSameResolution = (a: Resolution, b: Resolution) => a.width === b.width && a.height === b.height;

const getShape = ({ width, height }: Resolution) => width / height;

/** How far one resolution is from being the same shape as another, as a proportion. */
const getShapeDifference = (a: Resolution, b: Resolution) => Math.abs(getShape(a) / getShape(b) - 1);

/** The resolutions to choose from, from the highest: the desktop's own, and any lower ones of the same shape that the display has. */
export function getAvailableResolutions(modes: readonly DisplayMode[], desktop: Resolution): Resolution[] {
    const available: Resolution[] = [{ width: desktop.width, height: desktop.height }];

    // Displays often have several that are almost the same, such as 1366x768 and 1360x768, so this starts with those that are the closest in shape.
    const candidates = modes
        .filter(mode => mode.width >= minWidth && mode.height >= minHeight && mode.width <= desktop.width && mode.height <= desktop.height)
        .filter(mode => getShapeDifference(mode, desktop) <= shapeTolerance)
        .sort((a, b) => getShapeDifference(a, desktop) - getShapeDifference(b, desktop) || b.width - a.width);

    for (const { width, height } of candidates) {
        if (!available.some(other => Math.abs(width / other.width - 1) < 0.02)) {
            available.push({ width, height });
        }
    }

    return available.sort((a, b) => b.width - a.width);
}

/** A Mac's display often has the same resolution at more than one scale. This leaves only the largest scale that has room for the menus and the viewscreen, for each resolution and refresh rate. */
export function chooseScales<T extends ScaledMode>(modes: readonly T[]): T[] {
    const chosen = new Map<string, T>();

    for (const mode of modes) {
        const key = `${mode.width}x${mode.height}@${mode.refreshRate}`;
        const other = chosen.get(key);
        if (mode.pointWidth >= minWidth && mode.pointHeight >= minHeight && !(other && other.pointWidth <= mode.pointWidth)) {
            chosen.set(key, mode);
        }
    }

    return [...chosen.values()];
}

/** The way to drive the display at the given resolution: as often as the desktop is refreshed, or if it can't be, as close to that as it can. */
export function chooseMode(modes: readonly DisplayMode[], resolution: Resolution, desktop: DisplayMode): DisplayMode | undefined {
    return modes
        .filter(mode => isSameResolution(mode, resolution))
        .sort((a, b) => Math.abs(a.refreshRate - desktop.refreshRate) - Math.abs(b.refreshRate - desktop.refreshRate))[0];
}
