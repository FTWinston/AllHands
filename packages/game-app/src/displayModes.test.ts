import { describe, expect, it } from 'vitest';
import { chooseMode, getAvailableResolutions, type DisplayMode } from './displayModes';

const toMode = (name: string): DisplayMode => {
    const [width, height, refreshRate = 60] = name.split(/[x@]/).map(Number);
    return { width, height, refreshRate };
};

const getNames = (modes: string[], desktop: string) => getAvailableResolutions(modes.map(toMode), toMode(desktop)).map(({ width, height }) => `${width}x${height}`);

describe('getAvailableResolutions', () => {
    it.each([
        {
            display: 'a 1440p monitor',
            modes: ['640x480', '1024x768', '1176x664', '1280x720', '1280x1024', '1360x768', '1366x768', '1600x900', '1920x1080', '1920x1200', '2560x1440'],
            desktop: '2560x1440',
            expected: ['2560x1440', '1920x1080', '1600x900', '1366x768', '1280x720'],
        },
        {
            display: 'a 16:10 laptop',
            modes: ['1280x720', '1280x800', '1440x900', '1680x1050', '1920x1080', '1920x1200', '2560x1440', '2560x1600', '2880x1800'],
            desktop: '2880x1800',
            expected: ['2880x1800', '2560x1600', '1920x1200', '1680x1050', '1440x900', '1280x800'],
        },
        {
            display: 'an ultrawide monitor, where the lower one is a slightly different shape',
            modes: ['1920x1080', '2560x1080', '2560x1440', '3440x1440'],
            desktop: '3440x1440',
            expected: ['3440x1440', '2560x1080'],
        },
        {
            display: 'one with nothing else of its shape',
            modes: ['1024x768', '1920x1080', '2256x1504'],
            desktop: '2256x1504',
            expected: ['2256x1504'],
        },
    ])('has the lower ones that are the right shape, on $display', ({ modes, desktop, expected }) => {
        expect(getNames(modes, desktop)).toEqual(expected);
    });

    it('has none that are higher than the desktop', () => {
        expect(getNames(['1920x1080', '2560x1440', '3840x2160'], '1920x1080')).toEqual(['1920x1080']);
    });

    it('has each only once, however many refresh rates it has', () => {
        expect(getNames(['1920x1080@60', '1920x1080@144', '2560x1440@60', '2560x1440@144'], '2560x1440')).toEqual(['2560x1440', '1920x1080']);
    });
});

describe('chooseMode', () => {
    const modes = ['1920x1080@24', '1920x1080@60', '1920x1080@120', '1280x720@60'].map(toMode);

    it.each([
        { desktop: '2560x1440@120', expected: 120 },
        { desktop: '2560x1440@59', expected: 60 },
        { desktop: '2560x1440@144', expected: 120 },
    ])('is refreshed as close to as often as the desktop as it can be, for $desktop', ({ desktop, expected }) => {
        expect(chooseMode(modes, { width: 1920, height: 1080 }, toMode(desktop))).toEqual({ width: 1920, height: 1080, refreshRate: expected });
    });

    it('is nothing for a resolution that the display does not have', () => {
        expect(chooseMode(modes, { width: 1600, height: 900 }, toMode('2560x1440'))).toBeUndefined();
    });
});
