import { JoinRefused } from './JoinRefused';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof JoinRefused> = {
    title: 'player-ui/Join refused',
    component: JoinRefused,
    parameters: {
        layout: 'fullscreen',
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const CrewFull: Story = {
    args: { refusal: 'crewFull' },
};

export const NoSuchCrew: Story = {
    args: { refusal: 'noSuchCrew' },
};
