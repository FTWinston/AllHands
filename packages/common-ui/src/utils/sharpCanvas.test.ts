import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSharpCanvasSize, watchPixelRatio } from './sharpCanvas';

const maxPixels = 2560 * 1440;
const resolution = { maxPixels, minPixelRatio: 1 };

describe('getSharpCanvasSize', () => {
    it.each([
        { display: 'an unscaled one', cssWidth: 1920, cssHeight: 1080, displayPixelRatio: 1, expected: { width: 1920, height: 1080, pixelRatio: 1 } },
        { display: 'a laptop at 125%', cssWidth: 1536, cssHeight: 864, displayPixelRatio: 1.25, expected: { width: 1920, height: 1080, pixelRatio: 1.25 } },
        { display: 'a laptop at 175%', cssWidth: 1097, cssHeight: 617, displayPixelRatio: 1.75, expected: { width: 1920, height: 1080, pixelRatio: 1.75 } },
        { display: 'one with exactly as many as allowed', cssWidth: 1280, cssHeight: 720, displayPixelRatio: 2, expected: { width: 2560, height: 1440, pixelRatio: 2 } },
    ])('has every pixel of the display, on $display', ({ cssWidth, cssHeight, displayPixelRatio, expected }) => {
        expect(getSharpCanvasSize(cssWidth, cssHeight, displayPixelRatio, resolution)).toEqual(expected);
    });

    it.each([
        { display: 'a 4K one at 200%', cssWidth: 1920, cssHeight: 1080, displayPixelRatio: 2 },
        { display: 'a 4K one at 300%', cssWidth: 1280, cssHeight: 720, displayPixelRatio: 3 },
        { display: 'an ultrawide one at 200%', cssWidth: 2560, cssHeight: 720, displayPixelRatio: 2 },
        { display: 'one that is on its side', cssWidth: 1080, cssHeight: 1920, displayPixelRatio: 2 },
    ])('has as many pixels as allowed, in the same proportions, on $display', ({ cssWidth, cssHeight, displayPixelRatio }) => {
        const { width, height, pixelRatio } = getSharpCanvasSize(cssWidth, cssHeight, displayPixelRatio, resolution);

        expect(width * height / maxPixels).toBeCloseTo(1, 2);
        expect(width / height).toBeCloseTo(cssWidth / cssHeight, 2);
        expect(width / cssWidth).toBeCloseTo(pixelRatio, 2);
        expect(pixelRatio).toBeLessThan(displayPixelRatio);
    });

    it.each([
        { reason: 'that is more than allowed', cssWidth: 3840, cssHeight: 2160, displayPixelRatio: 2 },
        { reason: 'the page is zoomed out', cssWidth: 1920, cssHeight: 1080, displayPixelRatio: 0.5 },
        { reason: 'it has no size', cssWidth: 0, cssHeight: 0, displayPixelRatio: 1 },
    ])('never has less than one pixel for each CSS pixel, if that is the least it can have, even if $reason', ({ cssWidth, cssHeight, displayPixelRatio }) => {
        expect(getSharpCanvasSize(cssWidth, cssHeight, displayPixelRatio, resolution)).toEqual({ width: cssWidth, height: cssHeight, pixelRatio: 1 });
    });

    it('can have less than one pixel for each CSS pixel otherwise', () => {
        const { width, height, pixelRatio } = getSharpCanvasSize(1920, 1080, 1, { maxPixels: 1280 * 720, minPixelRatio: 0 });

        expect([width, height]).toEqual([1280, 720]);
        expect(pixelRatio).toBeCloseTo(2 / 3);
    });
});

describe('watchPixelRatio', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('notices every change, until it is stopped', () => {
        const queries: (EventTarget & { media: string })[] = [];
        const fakeWindow = {
            devicePixelRatio: 1,
            matchMedia: (media: string) => {
                const query = Object.assign(new EventTarget(), { media });
                queries.push(query);
                return query;
            },
        };
        vi.stubGlobal('window', fakeWindow);

        /** As in a browser, only the queries for the ratio it's changing from or to are told. */
        const change = (pixelRatio: number) => {
            const affected = [fakeWindow.devicePixelRatio, pixelRatio].map(ratio => `(resolution: ${ratio}dppx)`);
            fakeWindow.devicePixelRatio = pixelRatio;
            for (const query of queries.filter(({ media }) => affected.includes(media))) {
                query.dispatchEvent(new Event('change'));
            }
        };

        const onChange = vi.fn();
        const stop = watchPixelRatio(onChange);
        expect(onChange).not.toHaveBeenCalled();

        change(1.5);
        expect(onChange).toHaveBeenCalledTimes(1);
        change(2);
        expect(onChange).toHaveBeenCalledTimes(2);
        change(1);
        expect(onChange).toHaveBeenCalledTimes(3);

        stop();
        change(2);
        expect(onChange).toHaveBeenCalledTimes(3);
    });
});
