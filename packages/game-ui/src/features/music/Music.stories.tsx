import { BalanceCheck as BalanceCheckComponent } from './balance/BalanceCheck';
import { GameMusicPanel } from './game/GameMusicPanel';
import { liveEncounter } from './mixer/liveEncounter';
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

/** The music as the game plays it: the main menu's ramp, each encounter's song, the stations' song, and the endings. */
export const GameMusic: Story = {
    name: 'Game Music',
    render: () => <GameMusicPanel />,
};
