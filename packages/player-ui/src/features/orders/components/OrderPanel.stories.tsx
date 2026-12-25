import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { OrderPreviewCard } from 'common-data/features/cards/types/OrderPreview';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { OrderPanel as Component } from './OrderPanel';
import type { Snapshot } from '@colyseus/react';
import type { Meta, StoryObj } from '@storybook/react-vite';

const tacticalCards: CardType[] = ['laserArray', 'exploit', 'laserCannon', 'fusionTorpedo', 'lowYield', 'highYield'];

const deckCards: Snapshot<CardInstance>[] = tacticalCards.map((type, index) => ({ id: index + 1, type }));

/** Everything but Exploit has matches. */
const orderableCardIds = deckCards.filter(card => card.type !== 'exploit').map(card => card.id);

/** What the server would preview for any card: some owned, some new, and one the crew hasn't come across. */
const preview: OrderPreviewCard[] = [
    { type: 'lowYield', owned: true },
    { type: 'highYield', owned: true },
    { type: 'extendedRange', owned: false },
    { type: null, owned: false },
    { type: null, owned: false },
];

const meta: Meta<typeof Component> = {
    title: 'player-ui/Order Panel',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        crew: 'tactical',
        canOrder: true,
        price: 45,
        antimatter: 60,
        deckCards,
        orderableCardIds,
        pendingOrder: null,
        previewCardId: null,
        preview: [],
        deliveryCards: [],
        previewOrder: fn(),
        placeOrder: fn(),
        takeDelivery: fn(),
    },
    render: (args) => {
        // Act out what the server would do, so an order can be placed.
        const [previewCardId, setPreviewCardId] = useState(args.previewCardId);
        const [pendingOrder, setPendingOrder] = useState(args.pendingOrder);
        const [antimatter, setAntimatter] = useState(args.antimatter);

        return (
            <Component
                {...args}
                previewCardId={previewCardId}
                preview={previewCardId === null ? [] : preview}
                pendingOrder={pendingOrder}
                antimatter={antimatter}
                previewOrder={(cardId) => {
                    setPreviewCardId(cardId);
                    args.previewOrder(cardId);
                }}
                placeOrder={(cardId) => {
                    setPendingOrder(deckCards.find(card => card.id === cardId)!.type);
                    setAntimatter(antimatter => antimatter - args.price);
                    args.placeOrder(cardId);
                }}
            />
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const PlaceOrder: Story = {
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        // The dialog is rendered in a portal, outside the canvas.
        const page = within(canvasElement.ownerDocument.body);

        await userEvent.click(canvas.getByRole('button', { name: 'Choose a card to order' }));

        // A card's Choose button only shows once it's focused.
        await expect(page.queryByRole('button', { name: 'Choose' })).not.toBeInTheDocument();
        await expect(page.queryByRole('button', { name: 'Cannot choose' })).not.toBeInTheDocument();
        await expect(page.getByText('No matches')).toBeInTheDocument();

        // A card without matches can still be focused to read it, but its button can't be pressed.
        await userEvent.click(page.getByText('Exploit'));
        await expect(page.getByText('Exploit').closest('[tabindex]')).toHaveFocus();
        await expect(page.queryByRole('button', { name: 'Choose' })).not.toBeInTheDocument();
        await expect(page.getByRole('button', { name: 'Cannot choose' })).toBeDisabled();

        await userEvent.click(page.getByText('Fusion Torpedo'));
        await userEvent.click(page.getByRole('button', { name: 'Choose' }));
        await expect(args.previewOrder).toHaveBeenCalledWith(4);
        // The chosen card is shown, now outside the deck's grid.
        await expect(page.queryByRole('list', { name: 'Deck' })).not.toBeInTheDocument();
        await expect(page.getByText('Fusion Torpedo')).toBeVisible();
        await expect(page.getAllByText('Unknown card')).toHaveLength(2);
        await expect(page.getAllByText('In your deck')).toHaveLength(2);

        await userEvent.click(page.getByRole('button', { name: /Place order for/ }));
        await expect(args.placeOrder).toHaveBeenCalledWith(4);
        await expect(canvas.getByText('Work order placed')).toBeInTheDocument();
    },
};

export const Unaffordable: Story = {
    args: {
        antimatter: 30,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const page = within(canvasElement.ownerDocument.body);

        // The panel still shows, so its cards can be looked at.
        const panel = canvas.getByRole('region', { name: 'Order a card' });
        await expect(panel).toHaveTextContent(/You need 15 more/);
        // Both the price, and how much more is needed.
        await expect(within(panel).getAllByRole('img', { name: 'antimatter' })).toHaveLength(2);

        await userEvent.click(canvas.getByRole('button', { name: 'Choose a card to order' }));
        await userEvent.click(page.getByText('Laser Array'));
        await userEvent.click(page.getByRole('button', { name: 'Choose' }));

        await expect(page.getByRole('button', { name: /Place order for/ })).toBeDisabled();
        await expect(page.getByRole('dialog', { name: 'Order a card' })).toHaveTextContent(/You need 45 to place a work order/);
    },
};

export const Pending: Story = {
    args: {
        canOrder: false,
        pendingOrder: 'fusionTorpedo',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Work order placed')).toBeInTheDocument();
        await expect(canvas.queryByRole('button')).not.toBeInTheDocument();
    },
};
