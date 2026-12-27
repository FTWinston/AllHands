import { ErrorCode } from '@colyseus/sdk';
import { expect, fn, mocked, spyOn, userEvent, waitFor, within } from 'storybook/test';

import { GameUI as Component } from './GameUI';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'game-ui/GameUI',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    beforeEach: () => {
        window.electronAPI = { getClientConfig: fn(), startServer: fn(), stopServer: fn(), getSavedRun: fn().mockResolvedValue(null), quit: fn() };
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

type Canvas = ReturnType<typeof within>;

const getAddress = (canvas: Canvas) => canvas.findByRole('textbox', { name: 'Server address' });

/** The game that this computer hosts is joined from here directly, as the address that phones use could be wrong, or change. If that doesn't work, hosting can be tried again. */
export const HostingAGame: Story = {
    play: async ({ canvas }) => {
        spyOn(console, 'error').mockImplementation(() => {});
        const joinGame = spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
        const { startServer, stopServer } = window.electronAPI;
        mocked(startServer).mockResolvedValue({ ip: '10.255.255.1', port: 23552 });

        for (const tries of [1, 2]) {
            await userEvent.click(await canvas.findByRole('button', { name: 'Start single-crew game' }));
            await waitFor(() => expect(joinGame).toHaveBeenCalledTimes(tries));
            await expect(joinGame.mock.lastCall?.[0]).toMatch('127.0.0.1:23552');
            await expect(await canvas.findByText(/^Couldn't start the game\./)).toBeInTheDocument();
            await expect(startServer).toHaveBeenCalledTimes(tries);
            await waitFor(() => expect(stopServer).toHaveBeenCalledTimes(tries));
        }
    },
};

/** Carrying on with a saved game hosts it, just as starting a new one does. */
export const ContinuingAGame: Story = {
    beforeEach: () => {
        mocked(window.electronAPI.getSavedRun).mockResolvedValue({ sectorNumber: 2 });
    },
    play: async ({ canvas }) => {
        spyOn(console, 'error').mockImplementation(() => {});
        spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
        const { startServer, getSavedRun } = window.electronAPI;
        mocked(startServer).mockResolvedValue({ ip: '10.255.255.1', port: 23552 });

        await expect(getSavedRun).toHaveBeenCalled();
        await userEvent.click(await canvas.findByRole('button', { name: 'Continue: Sector 2' }));
        await expect(startServer).toHaveBeenCalledWith({ multiship: false, continueRun: true });
    },
};

/** Joining a game that isn't there comes back to the join screen, to correct the address, rather than to the main menu. */
export const JoiningAGame: Story = {
    play: async ({ canvas }) => {
        spyOn(console, 'error').mockImplementation(() => {});
        const fetchGame = spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
        const join = () => userEvent.click(canvas.getByRole('button', { name: 'Join' }));

        await userEvent.click(canvas.getByRole('button', { name: 'Join multi-crew game' }));
        await expect(canvas.queryByRole('alert')).toBeNull();
        await userEvent.type(await getAddress(canvas), '192.168.1.20');
        await userEvent.type(canvas.getByRole('spinbutton', { name: 'Port' }), '23552');
        await join();
        await expect(await canvas.findByRole('alert')).toHaveTextContent('No game was found at this address.');
        await expect(fetchGame).toHaveBeenCalledTimes(1);
        await expect(await getAddress(canvas)).toHaveValue('192.168.1.20');
        await expect(await getAddress(canvas)).toHaveFocus();
        await expect(canvas.getByRole('spinbutton', { name: 'Port' })).toHaveValue(23552);

        // A game that's there but won't have us is another matter.
        fetchGame.mockResolvedValue(Response.json({ code: ErrorCode.APPLICATION_ERROR, error: 'The game has already started' }, { status: 500 }));
        await userEvent.type(await getAddress(canvas), '1');
        await join();
        await expect(await canvas.findByText(/^The game at this address can't be joined\./)).toHaveRole('alert');
        await expect(mocked(window.fetch).mock.lastCall?.[0]).toMatch('192.168.1.201:23552');

        // What's typed might not be an address at all.
        await userEvent.clear(await getAddress(canvas));
        await userEvent.type(await getAddress(canvas), '192.168.1.300{Enter}');
        await expect(await canvas.findByText(/^No game was found at this address\./)).toHaveRole('alert');
        await expect(await getAddress(canvas)).toHaveValue('192.168.1.300');
        await expect(await getAddress(canvas)).toHaveFocus();

        // Going back to the main menu forgets about it.
        await userEvent.click(canvas.getByRole('button', { name: 'Go back' }));
        await expect(canvas.queryByRole('alert')).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Join multi-crew game' }));
        await expect(await getAddress(canvas)).toHaveValue('');
        await expect(canvas.queryByRole('alert')).toBeNull();
    },
};
