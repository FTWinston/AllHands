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
