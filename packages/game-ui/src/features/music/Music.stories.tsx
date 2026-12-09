import { BalanceCheck as BalanceCheckComponent } from './balance/BalanceCheck';
import { MusicMixerPanel } from './mixer/MusicMixerPanel';
import type { Meta, StoryObj } from '@storybook/react-vite';

/**
 * The encounter music, played by the real `MusicPlayer`, with controls standing in for the game.
 * The scores are in game-ui/src/features/music/scores: edit one while it plays, and it changes on the next step.
 */
const meta = {
    title: 'game-ui/features/music',
    component: MusicMixerPanel,
    parameters: {
        layout: 'fullscreen',
    },
} satisfies Meta<typeof MusicMixerPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Press Scripted encounter to hear one play out hands-free, from calm to a hard-won fight. */
export const MusicMixer: Story = {
    name: 'Music Mixer',
};

export const BalanceCheck: Story = {
    name: 'Balance Check',
    render: () => <BalanceCheckComponent />,
};
