import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { GameObjectInfo } from 'common-data/features/space/types/GameObjectInfo';
import { ReadonlyKeyframes } from 'common-data/features/space/types/Keyframes';
import { Position } from 'common-data/features/space/types/Position';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { TimeProviderContext } from 'common-ui/contexts/TimeProviderContext';
import { expect, fireEvent, fn, waitFor } from 'storybook/test';
import dropCellStyles from './DropCells.module.css';
import { HelmDisplay } from './HelmDisplay';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';

const playCard = fn();

/** A game clock that only moves when it's told to. */
const clock = { time: 0, getServerTime: () => clock.time };

/** Dragging cards onto the hexagons of helm's map. Strafe can go up to 6 units from the ship, so while it's dragged, the hexagons beyond that are shaded red. */
const meta: Meta = {
    title: 'player-ui/Helm/Dragging',
    parameters: {
        layout: 'fullscreen',
    },
    // Unlike other stories, these don't set the size of the window, as a drag is cancelled when that changes.
    beforeEach: () => {
        playCard.mockClear();
        clock.time = 0;
    },
};

export default meta;
type Story = StoryObj;

const still: ReadonlyKeyframes<Position> = [{ time: 0, x: 0, y: 0, angle: 0 }];

/** Flying up the map, by 3 units in the first second and 6 by the next. */
const flyingUp: ReadonlyKeyframes<Position> = [0, 1, 2].map(second => ({ time: second * 1000, x: 0, y: second * -3, angle: Math.PI / 2 }));

const helm = (props: Partial<ComponentProps<typeof HelmDisplay>> = {}) => (
    <TimeProviderContext.Provider value={clock}>
        <HelmDisplay
            cards={[{ id: 1, type: 'strafe' }, { id: 2, type: 'slowAndSteady' }]}
            power={5}
            deckSize={8}
            onPause={fn()}
            center={still}
            objects={{}}
            viewer={{ shipId: 'playerShip', faction: 'player', relations: {} }}
            cancelManeuver={fn()}
            weaponEffectsRef={{ current: [] }}
            playCard={playCard}
            {...props}
        />
    </TimeProviderContext.Provider>
);

/** Picks a card up from the hand, returning ways to move it over the hexagons and drop it. */
async function dragCard(canvasElement: HTMLElement, type: CardType) {
    const card = canvasElement.querySelector(`[data-card="${type}"]`)!;
    const page = canvasElement.ownerDocument;
    const pointer = { isPrimary: true, button: 0, pointerId: 1 };
    const { left, top } = card.getBoundingClientRect();
    let position = { clientX: left + 20, clientY: top + 20 };

    const move = async (clientX: number, clientY: number) => {
        position = { clientX, clientY };
        await fireEvent.pointerMove(page, { ...pointer, ...position });
    };

    const getCell = (id: string) => canvasElement.querySelector(`[data-cell="${id}"]`)!;

    await fireEvent.pointerDown(card, { ...pointer, ...position });
    await move(left + 20, top - 150);
    await waitFor(() => expect(getCell('0.000,0.000')).toBeInTheDocument());

    return {
        getCell,
        /** Moves to somewhere in a hexagon, as far from its middle as given, where 1 is all the way to its edge. */
        moveTo: async (id: string, across = 0, down = 0) => {
            const { left, top, width, height } = getCell(id).getBoundingClientRect();
            await move(left + width / 2 * (1 + across), top + height / 2 * (1 + down));
        },
        drop: () => fireEvent.pointerUp(page, { ...pointer, ...position }),
    };
}

/** The hexagon that the card would be played on. */
const getChosen = (canvasElement: HTMLElement) =>
    [...canvasElement.querySelectorAll<HTMLElement>(`.${dropCellStyles.dropping}`)].map(cell => cell.dataset.cell);

/** A card is played on the hexagon it's dropped on, which is outlined while the card is over it. */
export const DroppingOnAHexagon: Story = {
    render: () => helm(),
    play: async ({ canvasElement }) => {
        const { moveTo, drop } = await dragCard(canvasElement, 'strafe');

        await moveTo('0.000,-1.732');
        await waitFor(() => expect(getChosen(canvasElement)).toEqual(['0.000,-1.732']));
        await moveTo('1.500,-0.866');
        await waitFor(() => expect(getChosen(canvasElement)).toEqual(['1.500,-0.866']));

        // Anywhere in it will do.
        await moveTo('1.500,-2.598', -0.8);
        await waitFor(() => expect(getChosen(canvasElement)).toEqual(['1.500,-2.598']));
        await moveTo('1.500,-2.598', 0.4, 0.8);
        await expect(getChosen(canvasElement)).toEqual(['1.500,-2.598']);
        await expect(playCard).not.toHaveBeenCalled();

        await drop();
        await waitFor(() => expect(playCard.mock.calls).toEqual([[1, 'strafe', 'location', '1.500,-2.598']]));
        await waitFor(() => expect(canvasElement.querySelector('[data-cell]')).toBeNull());
    },
};

/** Nothing happens if a card is dropped somewhere it can't go. */
export const DroppingOutOfRange: Story = {
    render: () => helm(),
    play: async ({ canvasElement }) => {
        const { getCell, moveTo, drop } = await dragCard(canvasElement, 'strafe');

        await moveTo('0.000,-5.196');
        await waitFor(() => expect(getChosen(canvasElement)).toEqual(['0.000,-5.196']));
        await moveTo('0.000,-6.928');
        await waitFor(() => expect(getChosen(canvasElement)).toEqual([]));
        await expect(getCell('0.000,-6.928')).not.toHaveClass(dropCellStyles.couldDrop);

        await drop();
        await waitFor(() => expect(canvasElement.querySelector('[data-cell]')).toBeNull());
        await expect(playCard).not.toHaveBeenCalled();
    },
};

/** A damaged card can only be discarded, so can't go anywhere on the map. */
export const DraggingADamagedCard: Story = {
    render: () => helm({ cards: [{ id: 1, type: 'strafe', extraTraits: { damaged: ExtraTraitType.Normal } }] }),
    play: async ({ canvasElement }) => {
        const { moveTo, drop } = await dragCard(canvasElement, 'strafe');
        await expect(canvasElement.querySelector(`.${dropCellStyles.couldDrop}`)).toBeNull();

        await moveTo('0.000,-1.732');
        await expect(getChosen(canvasElement)).toEqual([]);
        await drop();
        await waitFor(() => expect(canvasElement.querySelector('[data-cell]')).toBeNull());
        await expect(playCard).not.toHaveBeenCalled();
    },
};

/** The ship keeps flying while a card is dragged, so a hexagon can go out of range, or come into it, without the pointer moving. */
export const FlyingOutOfRangeWhileDragging: Story = {
    render: () => helm({ center: flyingUp }),
    play: async ({ canvasElement }) => {
        const { moveTo, drop } = await dragCard(canvasElement, 'strafe');

        await moveTo('0.000,1.732');
        await waitFor(() => expect(getChosen(canvasElement)).toEqual(['0.000,1.732']));
        clock.time = 2000;
        await waitFor(() => expect(getChosen(canvasElement)).toEqual([]));

        clock.time = 0;
        await moveTo('0.000,-6.928');
        await expect(getChosen(canvasElement)).toEqual([]);
        clock.time = 1000;
        await waitFor(() => expect(getChosen(canvasElement)).toEqual(['0.000,-6.928']));

        await drop();
        await waitFor(() => expect(playCard.mock.calls).toEqual([[1, 'strafe', 'location', '0.000,-6.928']]));
    },
};

/** Dropping a card just after the hexagon under it goes out of range doesn't play it. */
export const DroppingOnceOutOfRange: Story = {
    render: () => helm({ center: flyingUp }),
    play: async ({ canvasElement }) => {
        const { moveTo, drop } = await dragCard(canvasElement, 'strafe');

        await moveTo('0.000,1.732');
        await waitFor(() => expect(getChosen(canvasElement)).toEqual(['0.000,1.732']));
        clock.time = 2000;
        await waitFor(() => expect(getChosen(canvasElement)).toEqual([]));

        await drop();
        await waitFor(() => expect(canvasElement.querySelector('[data-cell]')).toBeNull());
        await expect(playCard).not.toHaveBeenCalled();
    },
};

const raider: GameObjectInfo = { id: 'raider', name: 'Raider', appearance: 'kite-scout', faction: 'raiders', motion: [{ time: 0, x: 3, y: -5, angle: Math.PI }] };

/** A card that's aimed at a ship is played on the one nearest the hexagon it's dropped on, so it can go on any of them. */
export const DroppingNearAShip: Story = {
    render: () => helm({
        cards: [{ id: 1, type: 'orbit' }],
        objects: { raider },
        viewer: { shipId: 'playerShip', faction: 'player', relations: { raiders: RelationshipType.Hostile } },
    }),
    play: async ({ canvasElement }) => {
        const { moveTo, drop } = await dragCard(canvasElement, 'orbit');

        await moveTo('-1.500,-0.866');
        await waitFor(() => expect(getChosen(canvasElement)).toEqual(['-1.500,-0.866']));
        await drop();
        await waitFor(() => expect(playCard.mock.calls).toEqual([[1, 'orbit', 'ship', 'raider']]));
    },
};

/** With no ship to aim it at, it can't go anywhere. */
export const DroppingWithNoShips: Story = {
    render: () => helm({ cards: [{ id: 1, type: 'orbit' }] }),
    play: async ({ canvasElement }) => {
        const { moveTo, drop } = await dragCard(canvasElement, 'orbit');
        await expect(canvasElement.querySelector(`.${dropCellStyles.couldDrop}`)).toBeNull();

        await moveTo('-1.500,-0.866');
        await expect(getChosen(canvasElement)).toEqual([]);
        await drop();
        await waitFor(() => expect(canvasElement.querySelector('[data-cell]')).toBeNull());
        await expect(playCard).not.toHaveBeenCalled();
    },
};
