import { expect, userEvent, within } from 'storybook/test';
import { Button } from './Button';
import { ErrorBoundary as Component } from './ErrorBoundary';
import type { Meta, StoryObj } from '@storybook/react-vite';

const Broken = () => {
    throw new Error('An example of an error');
};

const meta = {
    title: 'common-ui/components/ErrorBoundary',
    component: Component,
    args: {
        children: <Broken />,
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ErrorBoundary: Story = {};

export const WithSuggestion: Story = {
    args: {
        suggestion: (
            <>
                <p>Reload to get back to the game.</p>
                <Button>Reload</Button>
            </>
        ),
    },
};

let isBroken = true;

const BrokenForNow = () => {
    if (isBroken) {
        throw new Error('An example of an error');
    }

    return <p>Working again</p>;
};

/** A suggestion can offer to show the contents again, which only helps once whatever was wrong with them has passed. */
export const TryingAgain: Story = {
    args: {
        children: <BrokenForNow />,
        suggestion: tryAgain => <Button onClick={tryAgain}>Try again</Button>,
    },
    beforeEach: () => {
        isBroken = true;
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: 'Try again' }));
        await expect(canvas.getByText('Sorry... there was an error')).toBeInTheDocument();

        isBroken = false;
        await userEvent.click(canvas.getByRole('button', { name: 'Try again' }));
        await expect(canvas.getByText('Working again')).toBeInTheDocument();
        await expect(canvas.queryByText('Sorry... there was an error')).toBeNull();
    },
};
