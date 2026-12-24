import { useState } from 'react';
import { Slider } from './Slider';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'common-ui/components/Slider',
    component: Slider,
    args: {
        label: 'Volume',
        value: 3,
        min: 0,
        max: 10,
        onValueChange: () => {},
    },
    render: (args) => {
        const [value, setValue] = useState(args.value);
        return <Slider {...args} value={value} onValueChange={setValue} />;
    },
} satisfies Meta<typeof Slider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithValueText: Story = {
    args: {
        label: 'Damage',
        valueText: 'lots',
        palette: 'danger',
    },
};
