import { BalanceCheck as BalanceCheckComponent } from './balance/BalanceCheck';
import { liveEncounter } from './mixer/liveEncounter';
import { MusicMixerPanel } from './mixer/MusicMixerPanel';
import type { Meta, StoryObj } from '@storybook/react-vite';

/**
 * The encounter music, played by the real `MusicPlayer`, with controls standing in for the game.
 * The scores are in content/general/music: edit one while it plays, and it changes on the next step.
 */
const meta = {
    title: 'common-ui/features/music',
    component: MusicMixerPanel,
    parameters: {
        layout: 'fullscreen',
    },
} satisfies Meta<typeof MusicMixerPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MusicMixer: Story = {
    name: 'Music Mixer',
};

/** A scripted encounter's game inputs, to hear one play out hands-free. Press Start. */
export const LiveEncounter: Story = {
    name: 'Live Encounter',
    args: {
        timeline: liveEncounter,
    },
};

export const BalanceCheck: Story = {
    name: 'Balance Check',
    render: () => <BalanceCheckComponent />,
};
