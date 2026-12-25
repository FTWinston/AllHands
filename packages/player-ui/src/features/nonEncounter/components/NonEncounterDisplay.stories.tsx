import { setViewport } from 'src/utils/setViewport';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { NonEncounterDisplay as Component } from './NonEncounterDisplay';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { DeckViewModel } from 'src/features/deck/types/DeckViewModel';
import type { OrdersModel } from 'src/features/orders/types/OrdersModel';

function createDeckView(atStation: boolean): DeckViewModel {
    return {
        cards: [{ id: 1, type: 'fusionTorpedo' }, { id: 2, type: 'laserArray' }],
        isOpen: false,
        setOpen: fn(),
        atStation,
        canSell: atStation,
        moveCard: fn(),
        sellCard: fn(),
    };
}

/** Tactical's work orders, with too little antimatter to place one. */
const tacticalOrders = {
    crew: 'tactical',
    canOrder: true,
    price: 45,
    antimatter: 30,
    deckCards: [{ id: 1, type: 'fusionTorpedo' }, { id: 2, type: 'laserArray' }],
    orderableCardIds: [1, 2],
    pendingOrder: null,
    previewCardId: null,
    preview: [],
    deliveryCards: [],
    previewOrder: fn(),
    placeOrder: fn(),
    takeDelivery: fn(),
} satisfies OrdersModel;

const meta: Meta<typeof Component> = {
    title: 'player-ui/Non-Encounter Display',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        crew: 'helm',
        onPause: fn(),
        deckSize: 10,
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** At a navigation beacon, helm's shop fills the display beneath the header, above their hand with the Warp Away card to leave. */
export const AtShopStation: Story = {
    args: {
        hand: [{ id: 201, type: 'warpAway' }],
        playHandCard: fn(),
        deckView: createDeckView(true),
        shop: {
            stationKind: 'navigationBeacon',
            cards: [{ id: 101, type: 'backAway' }, { id: 102, type: 'strafe' }, { id: 103, type: 'sweep' }],
            antimatter: 40,
            buyCard: fn(),
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('region', { name: 'Buy cards' })).toBeInTheDocument();
        await expect(canvas.getByText(/Helm cards are available to buy at this navigation beacon\./)).toBeInTheDocument();
        await expect(within(canvas.getByRole('list', { name: 'Cards for sale' })).getAllByRole('listitem')).toHaveLength(3);
        await expect(await canvas.findByText('Warp Away')).toBeInTheDocument();
    },
};

/**
 * At a shop station for another crew member, tactical can place a work order. The panel shows even when the ship can't afford one,
 * so its cards can still be looked at.
 */
export const OrderingElsewhere: Story = {
    args: {
        crew: 'tactical',
        orders: tacticalOrders,
        deckView: createDeckView(true),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        // The dialog is rendered in a portal, outside the canvas.
        const page = within(canvasElement.ownerDocument.body);
        await expect(canvas.getByText('30')).toBeInTheDocument();
        await expect(canvas.getByRole('region', { name: 'Order a card' })).toHaveTextContent(/You need 15 more/);

        await userEvent.click(canvas.getByRole('button', { name: 'Choose a card to order' }));
        await expect(await page.findByRole('dialog', { name: 'Order a card' })).toBeInTheDocument();
    },
};

/** Away from a station, the ship's antimatter isn't shown, as it can't be spent. It's on the main viewscreen instead. */
export const AwayFromStation: Story = {
    args: {
        crew: 'tactical',
        orders: { ...tacticalOrders, canOrder: false },
        deckView: createDeckView(false),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('button', { name: /My deck/ })).toBeInTheDocument();
        await expect(canvas.queryByText('30')).not.toBeInTheDocument();
    },
};

/** On a small phone, picking out a card scrolls its button into view, above the hand. */
export const BuyingOnSmallPhone: Story = {
    args: AtShopStation.args,
    play: async ({ canvasElement }) => {
        await setViewport(320, 568);
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByText('Back Away'));
        const buy = canvas.getByRole('button', { name: /Buy/ });

        await waitFor(() => {
            const rect = buy.getBoundingClientRect();
            return expect(buy).toContainElement(canvasElement.ownerDocument.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 3) as HTMLElement);
        }, { timeout: 3000 });
    },
};
