import { GameObjectInfo, RelationshipViewer } from 'common-data/features/space/types/GameObjectInfo';
import { Keyframes } from 'common-data/features/space/types/Keyframes';
import { Position } from 'common-data/features/space/types/Position';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { useLoopingKeyframes } from 'common-ui/hooks/useLoopingKeyframes';
import { useWeaponEffects } from 'common-ui/hooks/useWeaponEffects';
import { useMemo, useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { useFakePowerAndCards } from '../../engineer/components/EngineerDisplay.stories';
import { HelmDisplay as Component } from './HelmDisplay';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** Ships for ship cards (such as Orbit) to be dragged towards: a hostile one, and a friendly one. */
const otherShips: Record<string, GameObjectInfo> = {
    raider: {
        id: 'raider',
        name: 'Raider',
        appearance: 'kite-scout',
        faction: 'raiders',
        motion: [{ time: 0, x: 4, y: -3, angle: Math.PI }],
    },
    ally: {
        id: 'ally',
        name: 'Ally',
        appearance: 'chevron',
        faction: 'player',
        motion: [{ time: 0, x: -3, y: 4, angle: 0 }],
    },
};

const viewer: RelationshipViewer = { shipId: 'playerShip', faction: 'player', relations: { raiders: RelationshipType.Hostile } };

const meta: Meta<typeof Component> = {
    title: 'player-ui/Helm/UI',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        onPause: fn(),
    },
    render: (args) => {
        const { cards, expendCard, cardGeneration } = useFakePowerAndCards({
            ...args,
            cards: args.cards || [],
            createCard: (id: number) => ({
                id,
                type: 'slowAndSteady',
            }),
        });

        const [center, setCenter] = useState<Keyframes<Position>>(() => ([
            { time: Date.now(), x: 0, y: 0, angle: 0 },
            { time: Date.now() + 5000, x: 5, y: 0, angle: Math.PI / 4 },
            { time: Date.now() + 10000, x: 5, y: 5, angle: Math.PI / 2 },
            { time: Date.now() + 15000, x: 0, y: 5, angle: Math.PI },
        ]));

        const [activeManeuver, setActiveManeuver] = useState(args.activeManeuver);
        const [activeManeuverTimeout, setActiveManeuverTimeout] = useState<ReturnType<typeof setTimeout> | null>(null);

        useLoopingKeyframes<Position>(setCenter, 20000);

        // Create a player ship object that follows the center position
        const objects: Record<string, GameObjectInfo> = useMemo(() => ({
            playerShip: {
                id: 'playerShip',
                name: 'Player',
                appearance: 'chevron',
                faction: 'player',
                motion: center,
            },
            ...otherShips,
        }), [center]);

        const weaponEffectsRef = useWeaponEffects(null);

        return (
            <Component
                {...args}
                weaponEffectsRef={weaponEffectsRef}
                cardGeneration={cardGeneration}
                cards={cards}
                center={center}
                objects={objects}
                viewer={viewer}
                activeManeuver={activeManeuver}
                cancelManeuver={() => setActiveManeuver(null)}
                playCard={(cardId, targetType, targetId) => {
                    console.log(`dropped card ${cardId} on ${targetType} ${targetId}`);
                    expendCard(cardId);

                    if (activeManeuverTimeout) {
                        clearTimeout(activeManeuverTimeout);
                    }

                    setActiveManeuver({
                        startTime: Date.now(),
                        endTime: Date.now() + 15000,
                        power: 2,
                    });

                    setActiveManeuverTimeout(setTimeout(() => {
                        setActiveManeuver(null);
                        setActiveManeuverTimeout(null);
                    }, 15000));
                }}
            />
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const UI: Story = {
    args: {
        cards: [
            {
                id: 1,
                type: 'lockOn',
            },
            {
                id: 2,
                type: 'slowAndSteady',
            },
            {
                id: 3,
                type: 'zigZag',
            },
            {
                id: 4,
                type: 'orbit',
            },
        ],
        objects: {},
        power: 5,
    },
};

/** The ship has built Momentum, and has been still long enough that the ring around it is half drained. */
export const WithMomentum: Story = {
    args: {
        ...UI.args,
        momentumLevel: 3,
        momentumFade: { startTime: Date.now() - 30_000, endTime: Date.now() + 30_000 },
        evasion: 9,
        cards: [
            { id: 1, type: 'burn' },
            { id: 2, type: 'punchIt' },
            { id: 3, type: 'drift' },
            { id: 4, type: 'slowAndSteady' },
        ],
    },
};

/** A maneuver has just ended, so following on now would add a level of Momentum, even from none. The ring drains over the 2s window, which in a story only starts at load. */
export const FollowOn: Story = {
    args: {
        ...UI.args,
        momentumLevel: 0,
        followOn: { startTime: Date.now(), endTime: Date.now() + 600_000 },
        evasion: 0,
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('button', { name: /follow on now/ })).toBeInTheDocument();
    },
};

/** The ship is flying a maneuver, so the button that stops it shows the ship's evasion, with Momentum's bonus in it. */
export const ManeuveringEvasion: Story = {
    args: {
        ...UI.args,
        momentumLevel: 2,
        activeManeuver: { startTime: Date.now(), endTime: Date.now() + 600_000, power: 2 },
        evasion: 36,
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('button', { name: 'Stop maneuver, evasion 36%' })).toHaveTextContent('36%');
    },
};

/** Pressing the Momentum readout explains how Momentum works. */
export const MomentumHelp: Story = {
    args: {
        ...UI.args,
        momentumLevel: 2,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: /Momentum 2 of 5/ }));
        const popup = await within(document.body).findByText(/adds a level/);
        await expect(popup).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(within(document.body).queryByText(/adds a level/)).toBeNull());
    },
};

/** The ship has no Momentum, so there's no Momentum readout, and Drift, which needs some, is outlined in red. */
export const NoMomentum: Story = {
    args: {
        ...UI.args,
        momentumLevel: 0,
        cards: [
            { id: 1, type: 'drift' },
            { id: 2, type: 'slowAndSteady' },
        ],
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).queryByRole('button', { name: /Momentum \d of/ })).toBeNull();
    },
};
