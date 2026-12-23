import { useState } from 'react';
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test';
import { Select as Component } from './Select';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'common-ui/components/Select',
    component: Component,
    args: {
        label: 'Drink',
        hint: 'What the replicator makes for you.',
        options: [
            { value: 'tea', label: 'Tea', detail: 'Hot' },
            { value: 'coffee', label: 'Coffee', detail: 'Hotter' },
            { value: 'water', label: 'Water' },
        ],
        value: 'tea',
        onChange: fn(),
    },
    render: function Render(args) {
        const [value, setValue] = useState(args.value);
        return (
            <div style={{ width: '24em', maxWidth: '100%', minHeight: '20em' }}>
                <Component
                    {...args}
                    value={value}
                    onChange={(chosen) => {
                        setValue(chosen);
                        args.onChange(chosen);
                    }}
                />
            </div>
        );
    },
} satisfies Meta<typeof Component<string>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

/** All of the options, with the chosen one ticked. */
export const Open: Story = {
    play: async () => {
        await userEvent.click(screen.getByRole('combobox', { name: 'Drink' }));
        await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3));
        await expect(screen.getByRole('option', { name: /Tea/ })).toHaveAttribute('aria-selected', 'true');
    },
};

/** Clicking an option chooses it, and closes the list. */
export const Choosing: Story = {
    play: async (context) => {
        await Open.play!(context);
        await userEvent.click(screen.getByRole('option', { name: /Coffee/ }), { delay: 50 });
        await expect(context.args.onChange).toHaveBeenCalledWith('coffee');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
        await expect(screen.getByRole('combobox', { name: 'Drink' })).toHaveTextContent('Coffee');
    },
};

/** It can be opened, chosen from and closed without a mouse. */
export const ByKeyboard: Story = {
    play: async ({ args }) => {
        const trigger = screen.getByRole('combobox', { name: 'Drink' });
        await expect(trigger).toHaveAccessibleDescription('What the replicator makes for you.');

        await userEvent.tab();
        await expect(trigger).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(screen.getByRole('option', { name: /Tea/ })).toHaveFocus());
        await userEvent.keyboard('{ArrowDown}');
        await waitFor(() => expect(screen.getByRole('option', { name: /Coffee/ })).toHaveFocus());
        await userEvent.keyboard('{Enter}');
        await expect(args.onChange).toHaveBeenCalledWith('coffee');
        await waitFor(() => expect(trigger).toHaveFocus());

        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(screen.getByRole('option', { name: /Coffee/ })).toHaveFocus());
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
        await expect(args.onChange).toHaveBeenCalledOnce();
    },
};
