import { setViewport } from 'src/utils/setViewport';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { DeckOverCapPanel as Component } from './DeckOverCapPanel';
import type { Snapshot } from '@colyseus/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CardInstance } from 'common-data/features/cards/types/CardInstance';

const deck: Snapshot<CardInstance>[] = [
    { id: 1, type: 'laserArray' },
    { id: 2, type: 'laserArray' },
    { id: 3, type: 'laserCannon' },
    { id: 4, type: 'fusionTorpedo' },
    { id: 5, type: 'efficiency' },
    { id: 6, type: 'highYield' },
    { id: 7, type: 'powerCell' },
    { id: 8, type: 'acquireLock' },
    { id: 9, type: 'lowYield' },
    { id: 10, type: 'extendedRange' },
    { id: 11, type: 'fullSpread' },
    { id: 12, type: 'siegeLance' },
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

        await userEvent.click(canvas.getByText('Siege Lance'));
        await userEvent.click(canvas.getByRole('button', { name: 'Sell for 10 antimatter' }));
        await expect(args.sellDeckCard).toHaveBeenCalledWith(12);
    },
};

export const SellTwo: Story = {
    args: {
        deckCards: [...deck, { id: 602, type: 'laserCannon' }],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText(/Sell 2 of these/)).toBeInTheDocument();
    },
};

/** On a narrow phone, a card that's zoomed in is smaller, and moves over, so that it fits along with its trait descriptions, whichever column it's in. */
export const SellOneOnNarrowPhone: Story = {
    play: async ({ canvasElement }) => {
        await setViewport(320, 568);
        const screen = canvasElement.ownerDocument.body.getBoundingClientRect();

        const items = within(within(canvasElement).getByRole('list', { name: 'Deck cards' })).getAllByRole('listitem');
        // One in each column, and the one in the middle of the last row.
        for (const item of [items[0], items[1], items[2], items[12]]) {
            const card = item.querySelector<HTMLElement>('[tabindex="0"]')!;
            card.focus();

            await waitFor(async () => {
                // It has finished zooming in, and settled on which side to describe its traits.
                await expect(card.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running')).toHaveLength(0);
                const rects = [card, ...card.querySelectorAll('*')].map(element => element.getBoundingClientRect());
                await expect(Math.min(...rects.map(rect => rect.left))).toBeGreaterThanOrEqual(screen.left);
                await expect(Math.max(...rects.map(rect => rect.right))).toBeLessThanOrEqual(screen.right);
            }, { timeout: 3000 });
        }
    },
};
