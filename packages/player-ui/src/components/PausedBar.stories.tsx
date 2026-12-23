import { useState } from 'react';
import { PauseContext } from 'src/hooks/usePaused';
import { expect, userEvent, within } from 'storybook/test';
import { PausedBar as Component } from './PausedBar';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'player-ui/Paused Bar',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    render: () => {
        const [isPaused, setPaused] = useState(true);

        return (
            <PauseContext.Provider value={isPaused ? { canAct: false, resume: () => setPaused(false) } : null}>
                <div tabIndex={-1} data-card-hand>The hand</div>
                <Component />
            </PauseContext.Provider>
        );
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PausedBar: Story = {};

/** The Resume button goes once it's pressed, so the keyboard carries on from the hand. */
export const Resuming: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await expect(canvas.getByRole('alert')).toHaveTextContent('Game paused');

        canvas.getByRole('button', { name: 'Resume' }).focus();
        await userEvent.keyboard('{Enter}');
        await expect(canvas.queryByRole('button', { name: 'Resume' })).toBeNull();
        await expect(canvas.getByText('The hand')).toHaveFocus();
    },
};
