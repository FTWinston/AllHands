import { Cooldown } from 'common-data/types/Cooldown';
import { CSSProperties, StrictMode, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { TimeProviderContext } from '../contexts/TimeProviderContext';
import { Button } from './Button';
import { RadialProgress as Component } from './RadialProgress';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'common-ui/components/RadialProgress',
    component: Component,
    args: {
        title: 'Progress',
    },
    decorators: [
        Story => (
            <div style={{ position: 'relative', width: '4em', height: '4em', margin: '1em', borderRadius: '50%', color: 'white' }}>
                <Story />
            </div>
        ),
    ],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** It fills up over the cooldown, then empties. */
export const Filling: Story = {
    args: {
        progress: { startTime: Date.now(), endTime: Date.now() + 10_000 },
    },
};

/** It can be made to drain instead. */
export const Draining: Story = {
    args: {
        ...Filling.args,
        visualAdjustment: fraction => 1 - fraction,
    },
};

/** Around a box with cut corners, its end keeps to a constant speed along the outline. */
export const AroundABox: Story = {
    args: {
        ...Filling.args,
        cutCorners: '1em',
    },
    decorators: [
        Story => (
            <div style={{ position: 'relative', width: '6em', height: '2.2em', margin: '1em', borderRadius: '0 1em 0 1em', cornerShape: 'bevel', color: 'white' } as CSSProperties}>
                <Story />
            </div>
        ),
    ],
};

/** A game clock that only moves when it's told to. */
const clock = { time: 0, getServerTime: () => clock.time };

const cooldowns: Record<string, Cooldown | null> = {
    'First': { startTime: 0, endTime: 1000 },
    'Second': { startTime: 0, endTime: 4000 },
    'No cooldown': null,
};

/** It follows the game's clock, whatever that does, and shows a different cooldown as soon as it's given one, without having to be rendered in between. */
export const FollowingTheClock: Story = {
    beforeEach: () => {
        clock.time = 250;
    },
    render: (args) => {
        const [name, setName] = useState('First');

        return (
            <StrictMode>
                <TimeProviderContext.Provider value={clock}>
                    <Component {...args} progress={cooldowns[name]} />
                    {Object.keys(cooldowns).map(option => <Button key={option} onClick={() => setName(option)}>{option}</Button>)}
                </TimeProviderContext.Provider>
            </StrictMode>
        );
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const ring = canvas.getByRole('progressbar');
        const getShown = () => [ring.style.getPropertyValue('--fraction'), ring.getAttribute('aria-valuenow')];
        await expect(getShown()).toEqual(['0.25', '25']);

        clock.time = 500;
        await waitFor(() => expect(getShown()).toEqual(['0.5', '50']));

        // While the game is paused, there's nothing to change.
        let changes = 0;
        const observer = new MutationObserver(() => changes++);
        observer.observe(ring, { attributes: true });
        await new Promise(resolve => setTimeout(resolve, 200));
        await expect(changes).toBe(0);
        observer.disconnect();

        // The clock can be put back.
        clock.time = 400;
        await waitFor(() => expect(getShown()).toEqual(['0.4', '40']));

        // Changing cooldown takes effect straight away, even with the clock stopped.
        await userEvent.click(canvas.getByRole('button', { name: 'Second' }));
        await expect(getShown()).toEqual(['0.1', '10']);
        clock.time = 2000;
        await waitFor(() => expect(getShown()).toEqual(['0.5', '50']));

        await userEvent.click(canvas.getByRole('button', { name: 'No cooldown' }));
        await expect(getShown()).toEqual(['0', '0']);

        // It empties once the cooldown is over.
        await userEvent.click(canvas.getByRole('button', { name: 'Second' }));
        await expect(getShown()).toEqual(['0.5', '50']);
        clock.time = 4000;
        await waitFor(() => expect(getShown()).toEqual(['0', '0']));
    },
};
