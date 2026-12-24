import { expect, fn } from 'storybook/test';

import { MainMenu as Component } from './MainMenu';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'game-ui/Menus/MainMenu',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    // Use `fn` to spy on the onClick arg, which will appear in the actions panel once invoked: https://storybook.js.org/docs/essentials/actions#action-args
    args: {
        hostSingleCrewServer: fn(),
        hostMultiCrewServer: fn(),
        joinMultiCrewServer: fn(),
        showCardCompendium: fn(),
        showSettings: fn(),
        quit: fn(),
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MainMenu: Story = {
    args: {},
};

/** Hosting didn't work, such as because another copy of the game is using the port. */
export const HostingFailed: Story = {
    args: {
        hostingFailed: true,
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent("Couldn't start the game.");
        await expect(canvas.getByRole('button', { name: /Start single-crew game/ })).toBeEnabled();
    },
};
