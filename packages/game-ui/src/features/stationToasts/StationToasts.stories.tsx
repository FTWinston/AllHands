import { Screen } from 'common-ui/components/Screen';
import { StationToasts as Component } from './StationToasts';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'game-ui/Station Toasts',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    decorators: [
        Story => (
            <Screen>
                <Story />
            </Screen>
        ),
    ],
    args: {
        paused: false,
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Disconnected: Story = {
    args: {
        toasts: [{ role: 'helm', change: 'lost' }],
    },
};

export const Back: Story = {
    args: {
        toasts: [{ role: 'helm', change: 'back' }],
    },
};

/** There's no need to suggest pausing once it is. */
export const DisconnectedWhilePaused: Story = {
    args: {
        toasts: [{ role: 'science', change: 'lost' }],
        paused: true,
    },
};

/** As when the network drops, and some are back before others. */
export const Several: Story = {
    args: {
        toasts: [
            { role: 'tactical', change: 'lost' },
            { role: 'engineer', change: 'lost' },
            { role: 'science', change: 'lost' },
            { role: 'helm', change: 'back' },
        ],
    },
};
