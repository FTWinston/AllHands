import { useRef } from 'react';
import { expect, fn, mocked, spyOn, waitFor } from 'storybook/test';
import { Canvas as Component } from './Canvas';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'common-ui/components/Canvas',
    component: Component,
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Canvas: Story = {
    args: {
        draw: (ctx: CanvasRenderingContext2D, viewBounds: DOMRect) => {
            ctx.fillStyle = 'purple';
            ctx.fillRect(viewBounds.x, viewBounds.y, viewBounds.width * 0.5, viewBounds.height * 0.5);
            ctx.fillRect(
                viewBounds.x + viewBounds.width * 0.5,
                viewBounds.y + viewBounds.height * 0.5,
                viewBounds.width * 0.5,
                viewBounds.height * 0.5
            );
        },
        style: {
            width: 'calc(100vw - 2rem)',
            height: 'calc(100vh - 2rem)',
        },
    },

    render: (args) => {
        const canvas = useRef<HTMLCanvasElement>(null);
        return <Component {...args} ref={canvas} />;
    },
};

let changePixelRatio: (pixelRatio: number) => void;

/** Drawn at the display's own resolution, up to a limit. When that changes, as when the window moves to another display, it's drawn again, even if it isn't animated. */
export const AtDisplayResolution: Story = {
    args: {
        ...Canvas.args,
        resolution: { maxPixels: 800 * 400, minPixelRatio: 1 },
        style: { width: '400px', height: '200px' },
    },
    render: Canvas.render,
    // A story can't really change the display, so this acts as if it had.
    beforeEach: () => {
        const { matchMedia } = window;
        const pixelRatio = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')!;
        const setPixelRatio = (value: number) => Object.defineProperty(window, 'devicePixelRatio', { value, configurable: true });

        const query = new EventTarget() as MediaQueryList;
        window.matchMedia = media => media.startsWith('(resolution:') ? query : matchMedia.call(window, media);
        changePixelRatio = (value) => {
            setPixelRatio(value);
            query.dispatchEvent(new Event('change'));
        };
        setPixelRatio(1);

        return () => {
            window.matchMedia = matchMedia;
            Object.defineProperty(window, 'devicePixelRatio', pixelRatio);
        };
    },
    play: async ({ canvasElement }) => {
        const canvas = canvasElement.querySelector('canvas')!;
        const getAlpha = (x: number, y: number) => canvas.getContext('2d')!.getImageData(x, y, 1, 1).data[3];

        const expectDrawnAt = async (width: number, height: number) => {
            await waitFor(() => expect([canvas.width, canvas.height]).toEqual([width, height]));

            // Whatever its resolution, it's the same size on the page, with its top left and bottom right quarters filled.
            await expect([canvas.clientWidth, canvas.clientHeight]).toEqual([400, 200]);
            await waitFor(() => expect(getAlpha(width / 2 - 2, height / 2 - 2)).toBe(255));
            await expect(getAlpha(width / 2 + 1, height / 2 - 2)).toBe(0);
            await expect(getAlpha(width / 2 - 2, height / 2 + 1)).toBe(0);
            await expect(getAlpha(width - 1, height - 1)).toBe(255);
        };

        await expectDrawnAt(400, 200);

        changePixelRatio(1.5);
        await expectDrawnAt(600, 300);

        // That would be 1200 by 600, but it's only allowed as many pixels as this.
        changePixelRatio(3);
        await expectDrawnAt(800, 400);

        changePixelRatio(1);
        await expectDrawnAt(400, 200);
    },
};

/** Errors while drawing some frames don't stop later ones, which aren't affected by what the errors left unfinished. They're logged when they start, not every frame. */
export const RecoveringFromErrors: Story = {
    args: {
        ...Canvas.args,
        draw: fn(Canvas.args.draw),
        animate: true,
    },
    render: Canvas.render,
    play: async ({ args, canvasElement }) => {
        const logError = spyOn(console, 'error').mockImplementation(() => {});
        const draw = mocked(args.draw);
        const drawFrames = (count: number) => {
            draw.mockClear();
            return waitFor(() => expect(draw.mock.calls.length).toBeGreaterThanOrEqual(count));
        };

        await drawFrames(2);

        draw.mockImplementation((ctx) => {
            ctx.translate(100, 100);
            ctx.save();
            throw new Error('This frame cannot be drawn');
        });
        await drawFrames(5);
        await expect(logError).toHaveBeenCalledOnce();

        draw.mockImplementation(Canvas.args.draw);
        await drawFrames(2);
        const topLeft = canvasElement.querySelector('canvas')!.getContext('2d')!.getImageData(5, 5, 1, 1);
        await expect([...topLeft.data]).toEqual([128, 0, 128, 255]);
    },
};
