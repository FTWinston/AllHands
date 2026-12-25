import crewStyles from 'common-ui/CrewColors.module.css';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { GhostNotice as Component } from './GhostNotice';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Science/Ghost Notice',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Each time a ghost is found, the notice shows for a few seconds. Once it has faded, it leaves no gap. */
export const GhostNotice: Story = {
    render: () => {
        const [exposedTime, setExposedTime] = useState(() => Date.now());

        return (
            <div className={crewStyles.science}>
                <Component exposedTime={exposedTime} />
                <button type="button" onClick={() => setExposedTime(Date.now())}>Find another ghost</button>
            </div>
        );
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const fadeOut = () => canvas.getByRole('alert').getAnimations()[0].finish();

        await expect(canvas.getByRole('alert')).toHaveTextContent('Sensor ghost: no ship there');
        fadeOut();
        await waitFor(() => expect(canvas.queryByRole('alert')).toBeNull());

        await userEvent.click(canvas.getByRole('button', { name: 'Find another ghost' }));
        await expect(canvas.getByRole('alert')).toBeVisible();
    },
};
