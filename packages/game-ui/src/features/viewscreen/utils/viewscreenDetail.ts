import { createStoredValue } from 'common-ui/utils/storedValue';
import type { CanvasResolution } from 'common-ui/utils/sharpCanvas';

/** From the least detailed to the most. */
const details = ['low', 'medium', 'high'] as const;

export type ViewscreenDetail = typeof details[number];

/**
 * How many pixels space is drawn with, on the viewscreen and behind the menus. Everything else on them is always at the display's own resolution.
 * Fewer take less work, which matters most on a computer without a graphics card, as its processor has to draw every one.
 */
const resolutions: Record<ViewscreenDetail, CanvasResolution> = {
    low: { maxPixels: 1280 * 720, minPixelRatio: 0 },
    medium: { maxPixels: 1920 * 1080, minPixelRatio: 0 },
    // A 4K display has over twice as many, which could be too much for weak graphics. If it's scaled, this has fewer than that, but is still sharper than having one for each CSS pixel.
    high: { maxPixels: 2560 * 1440, minPixelRatio: 1 },
};

const viewscreenDetail = createStoredValue<ViewscreenDetail>('allhands.viewscreenDetail', 'high', stored => details.find(detail => detail === stored));

/** How sharply space is drawn on this device. Remembered between sessions. */
export const useViewscreenDetail = viewscreenDetail.useValue;

export const setViewscreenDetail = viewscreenDetail.set;

/** Go up to the next level of detail, going round to the lowest after the highest. */
export const cycleViewscreenDetail = () => setViewscreenDetail(details[(details.indexOf(viewscreenDetail.get()) + 1) % details.length]);

/** The resolution to draw space at. */
export const useViewscreenResolution = () => resolutions[useViewscreenDetail()];
