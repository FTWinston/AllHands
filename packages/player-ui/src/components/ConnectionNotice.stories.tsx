import { expect, waitFor, within } from 'storybook/test';
import { ConnectionNotice as Component } from './ConnectionNotice';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'player-ui/Connection Notice',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Connecting: Story = {
    args: {
        text: 'Connecting…',
    },
};

/** What to check only appears once it has been trying for a while. */
export const Reconnecting: Story = {
    args: {
        text: 'Reconnecting…',
    },
    play: async ({ canvasElement }) => {
        const notice = within(canvasElement).getByRole('alert');
        const advice = within(notice).getByText(/Check that the game is still open/);

        await expect(notice).toHaveTextContent('Reconnecting…');
        await expect(advice).not.toBeVisible();

        // Not waiting for real, as it's a while.
        advice.getAnimations().forEach(animation => animation.finish());
        await waitFor(() => expect(advice).toBeVisible());
    },
};
