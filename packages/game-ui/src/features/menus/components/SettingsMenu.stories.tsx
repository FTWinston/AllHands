import { expect, fn, userEvent, waitFor } from 'storybook/test';

import { setViewscreenDetail } from '../../viewscreen/utils/viewscreenDetail';
import { SettingsMenu as Component } from './SettingsMenu';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'game-ui/Menus/SettingsMenu',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    // Use `fn` to spy on the onClick arg, which will appear in the actions panel once invoked: https://storybook.js.org/docs/essentials/actions#action-args
    args: {
        back: fn(),
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SettingsMenu: Story = {
    args: {},
};

/** The space behind the menus is drawn in as much detail as the viewscreen, so changing that shows here straight away. */
export const ChangingTheDetail: Story = {
    beforeEach: () => {
        // As on a 2560x1440 display, whatever size this is really shown at.
        const { style } = document.documentElement;
        style.setProperty('--frame-width', '2560px');
        style.setProperty('--frame-height', '1440px');
        setViewscreenDetail('high');

        return () => {
            style.removeProperty('--frame-width');
            style.removeProperty('--frame-height');
            setViewscreenDetail('high');
        };
    },
    play: async ({ canvas, canvasElement }) => {
        const space = canvasElement.querySelector('canvas')!;
        const setting = canvas.getByRole('button', { name: /^Viewscreen detail/ });

        const expectDetail = async (name: string, width: number, height: number) => {
            await expect(setting).toHaveAccessibleName(`Viewscreen detail ${name}`);
            await waitFor(() => expect([space.width, space.height]).toEqual([width, height]));
            await expect([space.clientWidth, space.clientHeight]).toEqual([2560, 1440]);
        };

        await expectDetail('High', 2560, 1440);
        await userEvent.click(setting);
        await expectDetail('Low', 1280, 720);
        await userEvent.click(setting);
        await expectDetail('Medium', 1920, 1080);
        await userEvent.click(setting);
        await expectDetail('High', 2560, 1440);
    },
};
