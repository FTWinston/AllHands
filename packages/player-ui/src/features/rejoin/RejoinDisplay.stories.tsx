import { expect, fn, userEvent, within } from 'storybook/test';
import { RejoinDisplay } from './RejoinDisplay';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof RejoinDisplay> = {
    title: 'player-ui/Rejoin',
    component: RejoinDisplay,
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component: 'Shown to someone who has no station in a game that\'s underway, to take over an empty one.',
            },
        },
    },
    args: {
        claim: fn(),
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const OneEmptyStation: Story = {
    args: {
        emptyStations: ['science'],
    },
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('button', { name: 'Helm' })).toBeDisabled();

        await userEvent.click(canvas.getByRole('button', { name: 'Science' }));
        await expect(args.claim).toHaveBeenCalledWith('science');
    },
};

export const SeveralEmptyStations: Story = {
    args: {
        emptyStations: ['helm', 'tactical', 'engineer'],
    },
};

export const EveryStationTaken: Story = {
    args: {
        emptyStations: [],
    },
};
