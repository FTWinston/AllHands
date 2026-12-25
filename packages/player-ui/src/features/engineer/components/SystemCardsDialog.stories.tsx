import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { SystemCardsDialog as Component } from './SystemCardsDialog';
import type { Snapshot } from '@colyseus/react';
import type { Meta, StoryObj } from '@storybook/react-vite';

function createCards(types: CardType[], firstId: number): Snapshot<CardInstance>[] {
    return types.map((type, index) => ({ id: firstId + index, type }));
}

const meta: Meta<typeof Component> = {
    title: 'player-ui/Engineer/System Cards',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        system: 'tactical',
        isOpen: true,
        setOpen: fn(),
        hand: createCards(['laserArray', 'lowYield'], 1),
        deck: [
            { id: 3, type: 'fusionTorpedo', extraTraits: { stabilised: ExtraTraitType.Normal } },
            ...createCards(['laserCannon'], 4),
            { id: 5, type: 'highYield', extraTraits: { damaged: ExtraTraitType.Normal } },
            ...createCards(['fullSpread', 'overcharge'], 6),
            { id: 8, type: 'capacitorBypass', extraTraits: { critical: ExtraTraitType.Normal } },
            { id: 9, type: 'fullSpread', extraTraits: { expendable: ExtraTraitType.Normal } },
        ],
        // The expendable card doesn't count.
        health: { health: 6, maxHealth: 8, stabilised: 1, damaged: 1, critical: 1 },
        power: 3,
        shieldReinforced: false,
    },
    render: (args) => {
        const [isOpen, setOpen] = useState(args.isOpen);

        return (
            <>
                <button onClick={() => setOpen(true)}>Open</button>

                <Component
                    {...args}
                    isOpen={isOpen}
                    setOpen={(open) => {
                        setOpen(open);
                        args.setOpen(open);
                    }}
                />
            </>
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const CrewSystem: Story = {
    play: async ({ canvasElement }) => {
        // The dialog is portalled out of the story's canvas.
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText('Tactical cards')).toBeInTheDocument();

        await expect(page.getByRole('list', { name: 'Hand' }).children).toHaveLength(2);
        await expect(page.getByRole('list', { name: 'Deck' }).children).toHaveLength(7);

        // Only the deck is numbered.
        await expect(page.getAllByText(/^#\d+$/)).toHaveLength(7);

        // Only the hull has shields.
        await expect(page.queryByRole('button', { name: /^Shields/ })).not.toBeInTheDocument();

        // The health bar opens an explanation of its segments, as the tile has no room for one.
        await userEvent.click(page.getByRole('button', { name: 'Health 6 of 8' }));
        const health = await page.findByRole('dialog', { name: 'Health (6/8)' });
        await expect(health).toHaveTextContent('5 nominal');
        await expect(health).toHaveTextContent('1 stabilised: critically damaged if damaged again');
        await expect(health).toHaveTextContent('1 damaged: can be repaired');
        await expect(health).toHaveTextContent('1 critically damaged: can\'t be repaired');
    },
};

/** Choosing which card the system draws next, for the Expedite card. The one that's next already can't be chosen, nor can damaged ones. */
export const ChoosingNext: Story = {
    args: {
        choosing: 'next',
        onChooseCard: fn(),
    },
    play: async ({ args, canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText('Choose tactical\'s next card')).toBeInTheDocument();
        await expect(page.queryByRole('list', { name: 'Hand' })).not.toBeInTheDocument();

        // Of the 7 cards, the first is next already, one is damaged, and one is critically damaged.
        const deck = page.getByRole('list', { name: 'Deck' });
        await expect(within(deck).getAllByRole('button', { name: 'Draw next', hidden: true })).toHaveLength(4);

        (deck.children[1].querySelector('[tabindex="0"]') as HTMLElement).focus();
        await userEvent.click(within(deck.children[1] as HTMLElement).getByRole('button', { name: 'Draw next', hidden: true }));
        await expect(args.onChooseCard).toHaveBeenCalledWith(4);
    },
};

/** Choosing which card's damage to move, for the Triage card. Damaged and critically damaged cards can be chosen, in the hand as well as the deck. */
export const ChoosingDamaged: Story = {
    args: {
        choosing: 'damaged',
        onChooseCard: fn(),
        hand: [
            ...createCards(['fullSpread'], 1),
            { id: 2, type: 'lowYield', extraTraits: { damaged: ExtraTraitType.Normal } },
        ],
    },
    play: async ({ args, canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText('Choose a damaged tactical card')).toBeInTheDocument();
        await expect(page.getByText('Its damage moves to the last working card in the deck.')).toBeInTheDocument();

        const hand = page.getByRole('list', { name: 'Hand' });
        await expect(within(hand).getAllByRole('button', { name: 'Move damage', hidden: true })).toHaveLength(1);
        await expect(within(page.getByRole('list', { name: 'Deck' })).getAllByRole('button', { name: 'Move damage', hidden: true })).toHaveLength(2);

        (hand.children[1].querySelector('[tabindex="0"]') as HTMLElement).focus();
        await userEvent.click(within(hand.children[1] as HTMLElement).getByRole('button', { name: 'Move damage', hidden: true }));
        await expect(args.onChooseCard).toHaveBeenCalledWith(2);
    },
};

/** Hull and reactor cards are played as soon as they're drawn, so there's no hand to show. */
export const Reactor: Story = {
    args: {
        system: 'reactor',
        hand: [],
        deck: createCards(['reactorPowerHull', 'reactorPowerHelm', 'reactorPowerTactical', 'reactorPowerEngineer', 'reactorPowerScience', 'reactorPowerReactor'], 1),
        health: { health: 6, maxHealth: 6, stabilised: 0, damaged: 0, critical: 0 },
    },
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText('Reactor cards')).toBeInTheDocument();
        await expect(page.queryByText('Hand')).not.toBeInTheDocument();
        await expect(page.getByRole('list', { name: 'Deck' }).children).toHaveLength(6);
    },
};

/** Hull cards are played as they're drawn, so the hull has no hand either. It has shields, though, which open a description of what they'd do to a hit. */
export const Hull: Story = {
    args: {
        system: 'hull',
        hand: [],
        deck: [
            ...createCards(['hullShieldEmitter', 'hullShieldTuningEnergy'], 1),
            { id: 3, type: 'hullShieldEmitter', extraTraits: { damaged: ExtraTraitType.Normal } },
            ...createCards(['hullVolatileEmitter', 'hullBare', 'hullShieldTuningTorpedo'], 4),
        ],
        health: { health: 5, maxHealth: 6, stabilised: 0, damaged: 1, critical: 0 },
        shield: { level: 45, max: 60 },
    },
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText('Hull cards')).toBeInTheDocument();
        await expect(page.queryByText('Hand')).not.toBeInTheDocument();
        await expect(page.getByRole('list', { name: 'Deck' }).children).toHaveLength(6);

        await userEvent.click(page.getByRole('button', { name: 'Shields 75%' }));
        const shields = await page.findByRole('dialog', { name: 'Shields (45/60)' });
        await expect(shields).toHaveTextContent('At 3 hull power');
    },
};

/**
 * As cards are drawn, the rest move up the deck. Those at the start of a row wrap around to the end of the row above.
 * The hand holds up to five cards, so it gets a second row on the second draw, and the deck below glides down to make room.
 */
export const Drawing: Story = {
    render: (args) => {
        const [cards, setCards] = useState({ hand: args.hand, deck: args.deck });

        const draw = () => setCards(({ hand, deck }) => (deck.length > 0
            ? { hand: [...hand.slice(-4), deck[0]], deck: deck.slice(1) }
            : { hand, deck }));

        return (
            <>
                <button onClick={draw}>Draw</button>

                <Component {...args} {...cards} />
            </>
        );
    },
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        const deck = await page.findByRole('list', { name: 'Deck' });
        const cardAt = (index: number) => deck.children[index].querySelector('[data-shift-card-id]')!;
        const drawnCard = cardAt(0);
        const nextCard = cardAt(1);
        const wrappingCard = cardAt(3);

        await userEvent.click(page.getByRole('button', { name: 'Draw' }));

        // Each moved up one place.
        await expect(cardAt(0)).toBe(nextCard);
        await expect(cardAt(2)).toBe(wrappingCard);

        // The drawn card is put back, hidden from assistive tech, while it slides away.
        const leaving = deck.lastElementChild!;
        await expect(leaving).toContainElement(drawnCard as HTMLElement);
        await expect(leaving).toHaveAttribute('aria-hidden', 'true');
        await expect(leaving.getAnimations()).toHaveLength(1);

        // A card on the same row just slides, but one changing rows also fades out and back in.
        const keyframes = (card: Element) => (card.getAnimations()[0] as Animation & { effect: KeyframeEffect }).effect.getKeyframes();
        await expect(keyframes(nextCard)).toHaveLength(2);
        await expect(keyframes(wrappingCard)).toHaveLength(4);

        // The hand's height only animates once it gets another row.
        const hand = page.getByRole('list', { name: 'Hand' });
        await expect(hand.getAnimations()).toHaveLength(0);

        await userEvent.click(page.getByRole('button', { name: 'Draw' }));
        await expect(hand.children).toHaveLength(4);
        await expect(hand.getAnimations()).toHaveLength(1);
    },
};

export const EmptyDeck: Story = {
    args: {
        system: 'helm',
        hand: createCards(['zigZag'], 1),
        deck: [],
        health: { health: 1, maxHealth: 1, stabilised: 0, damaged: 0, critical: 0 },
    },
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        await expect(await page.findByText('The deck is empty.')).toBeInTheDocument();
    },
};
