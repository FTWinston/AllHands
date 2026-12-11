import { expect, fn, userEvent, within } from 'storybook/test';
import { DeckOverCapPanel as Component } from './DeckOverCapPanel';
import type { Snapshot } from '@colyseus/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CardInstance } from 'common-data/features/cards/types/CardInstance';

const deck: Snapshot<CardInstance>[] = [
    { id: 1, type: 'phaserStrip' },
    { id: 2, type: 'phaserStrip' },
    { id: 3, type: 'phaserCannon' },
    { id: 4, type: 'photonTorpedo' },
    { id: 5, type: 'efficiency' },
    { id: 6, type: 'highYield' },
    { id: 7, type: 'subCritical' },
    { id: 8, type: 'rapidFire' },
    { id: 9, type: 'lowYield' },
    { id: 10, type: 'extendedRange' },
    { id: 11, type: 'fullSpread' },
    { id: 12, type: 'weaponOvercharge' },
    // Just gained.
    { id: 601, type: 'quantumTorpedo' },
];

const meta: Meta<typeof Component> = {
    title: 'player-ui/Deck Over Cap Panel',
    component: Component,
    args: {
        deckCards: deck,
        maxDeckSize: 12,
        sellDeckCard: fn(),
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const SellOne: Story = {
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText(/Your deck holds 12 cards. Sell one of these/)).toBeInTheDocument();
        await expect(within(canvas.getByRole('list', { name: 'Deck cards' })).getAllByRole('listitem')).toHaveLength(13);

        await userEvent.click(canvas.getByText('Overcharge'));
        await userEvent.click(canvas.getByRole('button', { name: 'Sell for 10' }));
        await expect(args.sellDeckCard).toHaveBeenCalledWith(12);
    },
};

export const SellTwo: Story = {
    args: {
        deckCards: [...deck, { id: 602, type: 'phaserCannon' }],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText(/Sell 2 of these/)).toBeInTheDocument();
    },
};
