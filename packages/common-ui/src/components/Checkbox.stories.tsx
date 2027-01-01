import { useState } from 'react';
import { expect, fn, screen, userEvent } from 'storybook/test';
import { Checkbox as Component } from './Checkbox';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'common-ui/components/Checkbox',
    component: Component,
    args: {
        label: 'Drink',
        name: 'With milk',
        hint: 'The replicator is never sure how much.',
        checked: true,
        onChange: fn(),
    },
    render: function Render(args) {
        const [checked, setChecked] = useState(args.checked);
        return (
            <div style={{ width: '24em', maxWidth: '100%' }}>
                <Component
                    {...args}
                    checked={checked}
                    onChange={(newValue) => {
                        setChecked(newValue);
                        args.onChange(newValue);
                    }}
                />
            </div>
        );
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

const getCheckbox = () => screen.getByRole('checkbox', { name: 'Drink With milk' });

export const Checked: Story = {
    play: async () => {
        await expect(getCheckbox()).toBeChecked();
        await expect(getCheckbox()).toHaveAccessibleDescription('The replicator is never sure how much.');
    },
};

export const Unchecked: Story = {
    args: {
        checked: false,
    },
    play: async () => {
        await expect(getCheckbox()).not.toBeChecked();
    },
};

/** Clicking anywhere on it counts, not only on the box. Each click only counts once. */
export const Clicking: Story = {
    play: async ({ args }) => {
        await userEvent.click(screen.getByText('With milk'));
        await expect(getCheckbox()).not.toBeChecked();
        await userEvent.click(getCheckbox());
        await expect(getCheckbox()).toBeChecked();
        await expect(args.onChange).toHaveBeenNthCalledWith(1, false);
        await expect(args.onChange).toHaveBeenNthCalledWith(2, true);
        await expect(args.onChange).toHaveBeenCalledTimes(2);
    },
};

export const ByKeyboard: Story = {
    play: async ({ args }) => {
        await userEvent.tab();
        await expect(getCheckbox()).toHaveFocus();
        await userEvent.keyboard(' ');
        await expect(getCheckbox()).not.toBeChecked();
        await expect(args.onChange).toHaveBeenCalledOnce();
    },
};
