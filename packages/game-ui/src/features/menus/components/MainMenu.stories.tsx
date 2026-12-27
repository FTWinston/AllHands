import { expect, fn, screen, userEvent, within } from 'storybook/test';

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
        savedRun: null,
        continueRun: fn(),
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

/** Starting a new game would replace the one that's saved, so that has to be confirmed. */
export const WithSavedGame: Story = {
    args: {
        savedRun: { sectorNumber: 2 },
    },
    play: async ({ canvas, args }) => {
        await expect(canvas.getAllByRole('button')[0]).toHaveAccessibleName('Continue: Sector 2');
        await userEvent.click(canvas.getByRole('button', { name: 'Continue: Sector 2' }));
        await expect(args.continueRun).toHaveBeenCalled();

        await userEvent.click(canvas.getByRole('button', { name: 'Start single-crew game' }));
        const dialog = await screen.findByRole('dialog');
        await expect(dialog).toHaveTextContent('This will replace your saved game.');
        await expect(args.hostSingleCrewServer).not.toHaveBeenCalled();
        await userEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
        await expect(args.hostSingleCrewServer).toHaveBeenCalled();
    },
};

/** Such as when a card in it has since been taken out of the game. */
export const WithUnusableSavedGame: Story = {
    args: {
        savedRun: { problem: 'otherVersion' },
    },
    play: async ({ canvas }) => {
        const button = canvas.getByRole('button', { name: /^Continue/ });
        await expect(button).toBeDisabled();
        await expect(button).toHaveTextContent('Your saved game is from another version.');
        await expect(canvas.getByRole('button', { name: 'Start single-crew game' })).toBeEnabled();
    },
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
