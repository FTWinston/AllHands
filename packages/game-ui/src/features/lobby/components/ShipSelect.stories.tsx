import { playerShips, playerShipTypes, type PlayerShipDesign, type PlayerShipType } from 'common-data/features/ships/utils/playerShips';
import { useState } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { ShipSelect as Component } from './ShipSelect';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'game-ui/Lobby/Ship Select',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        value: 'standard',
        onChange: fn(),
        startCountdown: 0,
    },
    render: function Render(args) {
        const [value, setValue] = useState(args.value);
        return (
            <div style={{ width: '30em', padding: '1em' }}>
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
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

const getButton = () => screen.getByRole('button', { name: /^Ship/ });

export const Closed: Story = {
    play: async () => {
        await expect(getButton()).toHaveTextContent('Balanced');
    },
};

/** What the chosen ship starts with, a station at a time. */
export const Open: Story = {
    play: async () => {
        await userEvent.click(getButton());
        const panel = within(await screen.findByRole('dialog', { name: 'Choose a ship' }));
        await expect(panel.getByRole('tab', { name: /Your ship/ })).toHaveAttribute('aria-selected', 'true');
        // It's already chosen.
        await expect(panel.queryByRole('button', { name: 'Choose this ship' })).toBeNull();

        await userEvent.click(panel.getByRole('tab', { name: 'Tactical' }));
        const { tactical } = playerShips.standard;
        const cards = within(await panel.findByRole('tabpanel', { name: 'Tactical' }));
        await expect(cards.getAllByRole('listitem')).toHaveLength(new Set(tactical.cards).size);
        await expect(cards.getByRole('img', { name: '2 of these' })).toBeInTheDocument();
    },
};

/** As the panel covers the lobby, it says when the game's about to start. */
export const Launching: Story = {
    args: { startCountdown: 3 },
    play: async () => {
        await userEvent.click(getButton());
        await waitFor(() => expect(screen.getByRole('timer')).toHaveTextContent('Launching in 3'));
    },
};

/** Looking at another ship doesn't choose it until its button's pressed. There's only one real ship so far, so this has a made-up one. */
export const Choosing: Story = {
    beforeEach: () => {
        const designs = playerShips as Record<string, PlayerShipDesign>;
        const types = playerShipTypes as PlayerShipType[];
        const { standard } = playerShips;
        designs.test = {
            ...standard,
            label: 'Test',
            summary: 'Helm-heavy',
            description: 'A made-up ship, with more helm power and a much bigger helm deck.',
            appearance: 'circle',
            helm: { ...standard.helm, cards: [...standard.helm.cards, 'punchIt', 'juke', 'drift', 'orbit'], maxDeckSize: 16 },
            reactor: { ...standard.reactor, cards: [...standard.reactor.cards, 'reactorPowerHelm'] },
        };
        types.push('test' as PlayerShipType);

        return () => {
            types.pop();
            delete designs.test;
        };
    },
    play: async ({ args }) => {
        await userEvent.click(getButton());
        const panel = within(await screen.findByRole('dialog'));
        await userEvent.click(panel.getByRole('tab', { name: 'Test' }));
        const details = within(await panel.findByRole('tabpanel', { name: 'Test' }));
        await expect(details.getAllByRole('definition').map(stat => stat.textContent)).toEqual(['120', '12']);
        await expect(details.getByRole('row', { name: 'Helm 4 16' })).toBeInTheDocument();
        await expect(details.getByRole('row', { name: 'Tactical 3 12' })).toBeInTheDocument();
        await expect(within(details.getByRole('tabpanel', { name: 'Helm' })).getAllByRole('listitem')).toHaveLength(12);
        await expect(args.onChange).not.toHaveBeenCalled();

        // Closing it leaves the ship as it was, and it starts there next time.
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await expect(getButton()).toHaveFocus();
        await expect(getButton()).toHaveTextContent('Standard');

        await userEvent.keyboard('{Enter}');
        const reopened = within(await screen.findByRole('dialog'));
        await waitFor(() => expect(reopened.getByRole('tab', { name: /Your ship/ })).toHaveFocus());
        await userEvent.keyboard('{ArrowDown}');
        await userEvent.click(await reopened.findByRole('button', { name: 'Choose this ship' }));
        await expect(args.onChange).toHaveBeenCalledWith('test');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await expect(getButton()).toHaveTextContent('Test');
        await expect(getButton()).toHaveTextContent('Helm-heavy');
    },
};
