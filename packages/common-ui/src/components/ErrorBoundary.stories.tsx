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
                <p>Reload to get back to your station.</p>
                <Button>Reload</Button>
            </>
        ),
    },
};
