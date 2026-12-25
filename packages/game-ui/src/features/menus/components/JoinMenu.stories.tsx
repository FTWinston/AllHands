import { expect, fn, userEvent } from 'storybook/test';

import { JoinMenu as Component } from './JoinMenu';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'game-ui/Menus/JoinMenu',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    // Use `fn` to spy on the onClick arg, which will appear in the actions panel once invoked: https://storybook.js.org/docs/essentials/actions#action-args
    args: {
        joinServer: fn(),
        back: fn(),
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const JoinMenu: Story = {
    args: {},
};

/** There's nothing at the address that was tried, which is kept so that it can be corrected. */
export const NoGameFound: Story = {
    args: {
        failedJoin: { address: { ip: '192.168.1.20', port: 23552 }, wasRefused: false },
    },
    play: async ({ canvas, args }) => {
        const address = canvas.getByRole('textbox', { name: 'Server address' });
        await expect(address).toHaveValue('192.168.1.20');
        await expect(address).toHaveFocus();
        await expect(address).toBeInvalid();
        await expect(address).toHaveAccessibleDescription(/^No game was found at this address\./);

        await userEvent.type(address, '1');
        await userEvent.click(canvas.getByRole('button', { name: 'Join' }));
        await expect(args.joinServer).toHaveBeenCalledWith({ ip: '192.168.1.201', port: 23552 });
    },
};

/** There's a game at the address, but it can't be joined, so there's nothing wrong with the address. */
export const Refused: Story = {
    args: {
        failedJoin: { address: { ip: '192.168.1.20', port: 23552 }, wasRefused: true },
    },
    play: async ({ canvas }) => {
        const address = canvas.getByRole('textbox', { name: 'Server address' });
        await expect(address).toHaveFocus();
        await expect(address).toBeValid();
        await expect(address).toHaveAccessibleDescription(/^The game at this address can't be joined\./);
    },
};
