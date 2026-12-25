import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { DeckView as Component } from './DeckView';
import type { Snapshot } from '@colyseus/react';
import type { Meta, StoryObj } from '@storybook/react-vite';

const tacticalCards: CardType[] = ['laserArray', 'laserArray', 'laserCannon', 'fusionTorpedo', 'efficiency', 'highYield', 'powerCell', 'acquireLock'];

function createDeck(types: CardType[]): Snapshot<CardInstance>[] {
    return types.map((type, index) => ({ id: index + 1, type }));
}

const meta: Meta<typeof Component> = {
    title: 'player-ui/Deck View',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        isOpen: true,
        atStation: false,
        canSell: false,
        cards: createDeck(tacticalCards),
        setOpen: fn(),
        moveCard: fn(),
        sellCard: fn(),
    },
    render: (args) => {
        // Act out what the server would do, so the deck can be tried out.
        const [cards, setCards] = useState(args.cards);
        const [isOpen, setOpen] = useState(args.isOpen);

        return (
            <>
                <button onClick={() => setOpen(true)}>Open</button>

                <Component
                    {...args}
                    cards={cards}
                    isOpen={isOpen}
                    setOpen={(open) => {
                        setOpen(open);
                        args.setOpen(open);
                    }}
                    moveCard={(cardId, toIndex) => {
                        setCards((cards) => {
                            const order = [...cards];
                            const [card] = order.splice(order.findIndex(card => card.id === cardId), 1);
                            order.splice(toIndex, 0, card);
                            return order;
                        });
                        args.moveCard(cardId, toIndex);
                    }}
                    sellCard={(cardId) => {
                        setCards(cards => cards.filter(card => card.id !== cardId));
                        args.sellCard(cardId);
                    }}
                />
            </>
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Browsing: Story = {
    play: async ({ canvasElement }) => {
        // The view is portalled out of the story's canvas.
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText('My deck')).toBeInTheDocument();
        await expect(page.getByText('#8')).toBeInTheDocument();
        await expect(page.queryAllByRole('button', { name: 'Sell 10: gain 10 antimatter' })).toHaveLength(0);
    },
};

/** Selling a card asks for confirmation first. */
export const AtStation: Story = {
    args: {
        atStation: true,
        canSell: true,
    },
    play: async ({ canvasElement, args }) => {
        const page = within(canvasElement.ownerDocument.body);
        // A card's Sell button only shows once it's focused.
        await userEvent.click(await page.findByText('Laser Cannon'));
        await expect(page.getAllByRole('button', { name: 'Sell 10: gain 10 antimatter' })).toHaveLength(1);

        await userEvent.click(page.getByRole('button', { name: 'Sell 10: gain 10 antimatter' }));
        await expect(await page.findByText('Sell Laser Cannon for 10 antimatter? It will be removed from your deck.')).toBeInTheDocument();
        await userEvent.click(page.getByRole('button', { name: 'Cancel' }));
        await expect(args.sellCard).not.toHaveBeenCalled();

        await userEvent.click(page.getByText('Acquire Lock'));
        await userEvent.click(page.getByRole('button', { name: 'Sell 10: gain 10 antimatter' }));
        await userEvent.click(await page.findByRole('button', { name: 'Sell' }));
        await expect(args.sellCard).toHaveBeenCalledWith(8);
    },
};

/** At the first sector's outfitting station, cards can be re-ordered but not sold. */
export const AtFirstOutfittingStation: Story = {
    args: {
        atStation: true,
        canSell: false,
    },
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText(/Cards can be sold at later stations/)).toBeInTheDocument();

        await userEvent.click(page.getByText('Laser Cannon'));
        await expect(page.queryAllByRole('button', { name: 'Sell 10: gain 10 antimatter' })).toHaveLength(0);
    },
};

export const AtStationMinimumDeck: Story = {
    args: {
        atStation: true,
        canSell: true,
        cards: createDeck(tacticalCards.slice(0, 6)),
    },
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText(/your deck can't have fewer than 6 cards/)).toBeInTheDocument();

        await userEvent.click(page.getByText('Laser Cannon'));
        await expect(page.getByRole('button', { name: 'Sell 10: gain 10 antimatter' })).toBeDisabled();
    },
};

const getOrder = () => [...document.querySelectorAll('ol[aria-label="Deck"] > li')].map(item => item.getAttribute('aria-label'));

/** A card's Move button picks it up, and then the card to put it before is tapped. */
export const MovingByTapping: Story = {
    args: {
        atStation: true,
        canSell: true,
    },
    play: async ({ canvasElement, args }) => {
        const page = within(canvasElement.ownerDocument.body);
        await userEvent.click(await page.findByText('Laser Cannon'));
        await userEvent.click(page.getByRole('button', { name: 'Move Laser Cannon' }));
        await expect(page.getByRole('group', { name: 'Laser Cannon Choose the card to put it before' })).toHaveFocus();

        // Either side of it is where it already is.
        await expect(page.queryByRole('button', { name: /^Before #[34],/ })).toBeNull();
        await userEvent.click(page.getByRole('button', { name: 'Before #1, Laser Array' }));
        await expect(args.moveCard).toHaveBeenLastCalledWith(3, 0);
        await expect(getOrder().slice(0, 4)).toEqual(['#1, Laser Cannon', '#2, Laser Array', '#3, Laser Array', '#4, Fusion Torpedo']);
        await expect(page.getByRole('listitem', { name: '#1, Laser Cannon' })).toHaveFocus();
        await expect(page.queryByRole('button', { name: /^Before/ })).toBeNull();

        await userEvent.click(page.getByText('Laser Cannon'));
        await userEvent.click(page.getByRole('button', { name: 'Move Laser Cannon' }));
        await userEvent.click(page.getByRole('button', { name: 'Bottom of deck' }));
        await expect(args.moveCard).toHaveBeenLastCalledWith(3, 7);
        await expect(getOrder().at(-1)).toBe('#8, Laser Cannon');
    },
};

/** Moving a card with a keyboard, and changing your mind, which doesn't close the deck. */
export const MovingByKeyboard: Story = {
    args: {
        atStation: true,
        canSell: false,
    },
    play: async ({ canvasElement, args }) => {
        const page = within(canvasElement.ownerDocument.body);
        await page.findByText('My deck');
        const tabTo = async (role: string, name: string) => {
            for (let i = 0; i < 40; i++) {
                await userEvent.tab();
                if (page.queryByRole(role, { name }) === document.activeElement) {
                    return;
                }
            }
            throw new Error(`Couldn't tab to ${name}`);
        };

        await tabTo('group', 'Laser Cannon');
        await userEvent.tab();
        await expect(page.getByRole('button', { name: 'Move Laser Cannon' })).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await userEvent.keyboard('{Escape}');
        await expect(page.getByText('My deck')).toBeInTheDocument();
        await expect(page.queryByRole('button', { name: /^Before/ })).toBeNull();
        await expect(page.getByRole('group', { name: 'Laser Cannon' })).toHaveFocus();
        await expect(args.moveCard).not.toHaveBeenCalled();
        await expect(args.setOpen).not.toHaveBeenCalled();

        await userEvent.tab();
        await userEvent.keyboard(' ');
        await tabTo('button', 'Before #6, High Yield');
        await userEvent.keyboard('{Enter}');
        await expect(args.moveCard).toHaveBeenCalledTimes(1);
        await expect(args.moveCard).toHaveBeenLastCalledWith(3, 4);
        await expect(getOrder()[4]).toBe('#5, Laser Cannon');
    },
};
