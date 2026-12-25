import { Screen } from 'common-ui/components/Screen';
import { expect } from 'storybook/test';
import { StationDisplay as Component } from './StationDisplay';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'game-ui/Station Display',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    decorators: [
        Story => (
            <Screen>
                <Story />
            </Screen>
        ),
    ],
    args: {
        antimatter: 40,
        showMenu: () => {},
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const RepairStation: Story = {
    args: { kind: 'repair', name: 'Repair station A4' },
};

export const NavigationBeacon: Story = {
    args: { kind: 'navigationBeacon', name: 'Navigation beacon C3' },
};

export const ArmsDealer: Story = {
    args: { kind: 'armsDealer', name: 'Arms dealer D6' },
    play: async ({ canvas }) => {
        // Only the menu button opens the menu, not the rest of the bar it's in.
        const menu = canvas.getByRole('button', { name: 'Menu' });
        const { left, right, top, height } = menu.getBoundingClientRect();
        const at = (x: number) => menu.ownerDocument.elementFromPoint(x, top + height / 2)?.closest('button');
        await expect(at((left + right) / 2)).toBe(menu);
        await expect(at(right + 20)).not.toBe(menu);
        await expect(at(menu.ownerDocument.documentElement.clientWidth / 2)).not.toBe(menu);
    },
};

export const MachineShop: Story = {
    args: { kind: 'machineShop', name: 'Machine shop E1' },
};

export const ResearchOutpost: Story = {
    args: { kind: 'researchOutpost', name: 'Research outpost F4' },
};
