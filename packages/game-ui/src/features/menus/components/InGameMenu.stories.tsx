import { expect, fn, screen, userEvent } from 'storybook/test';

import { InGameMenu as Component } from './InGameMenu';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'game-ui/Menus/InGameMenu',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    // Use `fn` to spy on the onClick arg, which will appear in the actions panel once invoked: https://storybook.js.org/docs/essentials/actions#action-args
    args: {
        resumeGame: fn(),
        difficulty: 'normal',
        showDifficulty: fn(),
        showSettings: fn(),
        isSaved: true,
        disconnect: fn(),
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InGameMenu: Story = {
    args: {},
};

const quit = async (canvas: Parameters<NonNullable<Story['play']>>[0]['canvas']) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Quit to main menu' }));
    return screen.findByRole('dialog');
};

export const QuittingASavedGame: Story = {
    play: async ({ canvas }) => {
        await expect(await quit(canvas)).toHaveTextContent('Your progress will be saved.');
    },
};

/** Such as one with several crews. */
export const QuittingAnUnsavedGame: Story = {
    args: { isSaved: false },
    play: async ({ canvas }) => {
        await expect(await quit(canvas)).not.toHaveTextContent('saved');
    },
};
