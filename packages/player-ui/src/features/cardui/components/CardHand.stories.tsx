import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { Button } from 'common-ui/components/Button';
import { getCardKeywords } from 'common-ui/features/cards/utils/getCardKeywords';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { useState } from 'react';
import { setViewport } from 'src/utils/setViewport';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { CardDropTarget } from './CardDropTarget';
import { CardHand } from './CardHand';
import { DragCardProvider } from './DragCardProvider';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof CardHand> = {
    title: 'player-ui/Card Hand',
    component: CardHand,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        availablePower: 2,
    },
    render: (args) => {
        const [cards, setCards] = useState(args.cards);
        const [nextId, setNextId] = useState(10);

        const handleCardDropped = (cardId: number, targetId: string | null) => {
            console.log(`dropped card ${cardId} on target ${targetId}`);
            setCards(cards => cards.filter(card => card.id !== cardId));
            fn();
        };

        return (
            <DragCardProvider onCardDropped={handleCardDropped}>
                <div style={{ height: '100dvh', display: 'flex' }}>
                    <CardHand {...args} cards={cards} />

                    <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', maxWidth: 'calc(100vw - 20em)', flexWrap: 'wrap', gap: '3em' }}>
                        <CardDropTarget
                            id="location-drop"
                            targetType="location"
                        >
                            Location drop
                        </CardDropTarget>
                        <CardDropTarget
                            id="enemy-drop"
                            targetType="enemy"
                        >
                            Enemy drop
                        </CardDropTarget>
                        <CardDropTarget
                            id="system-drop"
                            targetType="system"
                        >
                            System drop
                        </CardDropTarget>
                        <CardDropTarget
                            id="weapon-slot-drop"
                            targetType="weapon-slot"
                        >
                            Weapon slot drop
                        </CardDropTarget>
                        <CardDropTarget
                            id="weapon-drop"
                            targetType="weapon"
                        >
                            Weapon drop
                        </CardDropTarget>
                        <CardDropTarget
                            id="ship-drop"
                            targetType="ship"
                        >
                            Ship drop
                        </CardDropTarget>
                    </div>

                    <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: '1em' }}>
                        <Button
                            onClick={() => {
                                setCards(cards => [...cards, {
                                    id: nextId,
                                    type: 'slowAndSteady',
                                }]);
                                setNextId(id => id + 1);
                            }}
                        >
                            Add card
                        </Button>

                        <Button
                            onClick={() => setCards((cards) => {
                                if (cards.length === 0) {
                                    return cards;
                                }
                                const idx = Math.floor(Math.random() * cards.length);
                                return cards.filter((_, i) => i !== idx);
                            })}
                        >
                            Remove card
                        </Button>

                        <Button
                            onClick={() => setCards((cards) => {
                                // Each change comes as a new card object, as it does from the game's state.
                                const index = cards.findIndex(card => !card.extraTraits?.['damaged']);
                                return index === -1
                                    ? cards
                                    : cards.map((card, i) => i === index ? { ...card, extraTraits: { ...card.extraTraits, damaged: ExtraTraitType.Normal } } : card);
                            })}
                        >
                            Damage card
                        </Button>
                    </div>
                </div>
            </DragCardProvider>
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
    args: {
        cards: [],
    },
};

export const Three: Story = {
    args: {
        cards: [
            {
                id: 1,
                type: 'slowAndSteady',
            },
            {
                id: 2,
                type: 'laserArray',
            },
            {
                id: 3,
                type: 'acquireLock',
            },
        ],
    },
};

/** A card that's damaged while in the hand shows as damaged. */
export const CardDamagedInHand: Story = {
    args: {
        cards: [
            {
                id: 1,
                type: 'slowAndSteady',
            },
            {
                id: 2,
                type: 'laserArray',
            },
        ],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.queryByText('Damaged')).not.toBeInTheDocument();

        await userEvent.click(canvas.getByRole('button', { name: 'Damage card' }));
        await expect(await canvas.findByText('Damaged')).toBeInTheDocument();
    },
};

export const Five: Story = {
    args: {
        cards: [
            {
                id: 1,
                type: 'auxPower',
            },
            {
                id: 2,
                type: 'jam',
            },
            {
                id: 3,
                type: 'laserArray',
            },
            {
                id: 4,
                type: 'slowAndSteady',
            },
            {
                id: 5,
                type: 'lowYield',
            },
        ],
    },
};

export const Nine: Story = {
    args: {
        cards: [
            {
                id: 1,
                type: 'auxPower',
            },
            {
                id: 2,
                type: 'jam',
            },
            {
                id: 3,
                type: 'laserArray',
            },
            {
                id: 4,
                type: 'slowAndSteady',
            },
            {
                id: 5,
                type: 'lowYield',
            },
            {
                id: 6,
                type: 'acquireLock',
            },
            {
                id: 7,
                type: 'jam',
            },
            {
                id: 8,
                type: 'laserArray',
            },
            {
                id: 9,
                type: 'slowAndSteady',
            },
        ],
    },
};

/** Checks that a card's trait descriptions, and those of any keywords, are all on the screen, and don't cover it or its buttons, once they've faded in and it has got to where it's going. */
async function expectTraitsClear(card: HTMLElement, type: CardType, extraTraitCount = 0) {
    const { name, traits, description } = getCardDefinition(type);
    const headings = await waitFor(() => {
        const headings = within(card).getAllByRole('heading').filter(heading => heading.textContent !== name);
        expect(headings).toHaveLength((traits?.length ?? 0) + getCardKeywords(description).length + extraTraitCount);
        expect(getComputedStyle(headings[0].parentElement!.parentElement!).opacity).toBe('1');
        expect(card.getAnimations()).toHaveLength(0);
        return headings;
    }, { timeout: 3_000 });

    const screen = document.body.getBoundingClientRect();
    const face = within(card).getByText(name).closest('[data-card] > *')!.getBoundingClientRect();
    const buttons = within(card).getByRole('button', { name: new RegExp(`^Play ${name}`) }).parentElement!.getBoundingClientRect();
    await expect(face.left).toBeGreaterThanOrEqual(screen.left);
    await expect(face.right).toBeLessThanOrEqual(screen.right);

    const boxes = headings.map(heading => heading.parentElement!);
    for (const box of boxes) {
        const trait = box.getBoundingClientRect();
        await expect(trait.left).toBeGreaterThanOrEqual(screen.left);
        await expect(trait.right).toBeLessThanOrEqual(screen.right);
        await expect(trait.top).toBeGreaterThanOrEqual(screen.top);
        await expect(trait.bottom).toBeLessThanOrEqual(screen.bottom);
        await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
        // Beside the card, or above it. Being beside the card doesn't stop one from reaching its buttons, if they're wider than it.
        for (const other of [face, buttons]) {
            await expect(trait.left >= other.right - 1 || trait.right <= other.left + 1 || trait.bottom <= other.top + 1).toBe(true);
        }
    }

    return parseFloat(getComputedStyle(boxes[0].parentElement!).fontSize);
}

/** On the smallest phones, there's no room for a card's trait descriptions beside it, nor always above it, so the card moves to the side of the screen, and they shrink to fit beside it. */
export const TraitsOnASmallPhone: Story = {
    args: {
        cards: [
            { id: 1, type: 'jam' },
            { id: 2, type: 'tractorBeam' },
            { id: 3, type: 'siegeLance' },
            { id: 4, type: 'lowYield' },
        ],
    },
    beforeEach: async () => {
        await setViewport(320, 568);
    },
    play: async ({ canvasElement }) => {
        for (const type of ['tractorBeam', 'siegeLance'] as const) {
            const card = canvasElement.querySelector<HTMLElement>(`[data-card="${type}"]`)!;
            await userEvent.click(card);
            await expectTraitsClear(card.closest<HTMLElement>('[data-moves-aside]')!, type);
        }
    },
};

/** This has the width for them beside a card that's at the edge of the screen, but not the height for as many as this at full size, so they still shrink a little. */
export const TraitsOnAShortPhone: Story = {
    args: {
        cards: [
            { id: 1, type: 'tractorBeam', extraTraits: { expendable: ExtraTraitType.Normal } },
            { id: 2, type: 'lowYield' },
            { id: 3, type: 'jam' },
        ],
    },
    beforeEach: async () => {
        await setViewport(375, 667);
    },
    play: async ({ canvasElement }) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-card="tractorBeam"]')!;
        await userEvent.click(card);
        await expect(await expectTraitsClear(card.closest<HTMLElement>('[data-moves-aside]')!, 'tractorBeam', 1)).toBeGreaterThan(13);
    },
};

/** They're put in the right place even if the card takes longer than usual to get there, as it can on a phone that's struggling. */
export const TraitsOnASlowPhone: Story = {
    ...TraitsOnASmallPhone,
    play: async ({ canvasElement }) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-card="siegeLance"]')!;
        await userEvent.click(card);

        const moves = document.getAnimations().filter(animation => animation instanceof window.CSSTransition && animation.transitionProperty === 'transform');
        await expect(moves).not.toHaveLength(0);
        for (const move of moves) {
            move.playbackRate = 0.4;
        }
        await Promise.all(moves.map(move => move.finished));

        await expectTraitsClear(card.closest<HTMLElement>('[data-moves-aside]')!, 'siegeLance');
    },
};
