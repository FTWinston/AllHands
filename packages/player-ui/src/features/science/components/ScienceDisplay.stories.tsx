import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { setViewport } from 'src/utils/setViewport';
import { expect, fn, userEvent, within } from 'storybook/test';
import { useFakePowerAndCards } from '../../engineer/components/EngineerDisplay.stories';
import { ScienceDisplay as Component } from './ScienceDisplay';
import { Engineer_Effects, Tactical_Full } from './ScienceTarget.stories';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Science/UI',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        onPause: fn(),
        targets: [],
        modifierSlot: null,
        substanceSlot: null,
        deliverySlot: null,
        insight: 0,
        viewer: { shipId: null, faction: 'player', relations: { raiders: RelationshipType.Hostile } },
    },
    render: (args) => {
        const { cards, expendCard, cardGeneration } = useFakePowerAndCards({
            ...args,
            cards: args.cards || [],
            createCard: (id: number) => ({
                id,
                type: 'jam',
            }),
        });

        return (
            <Component
                {...args}
                cardGeneration={cardGeneration}
                cards={cards}
                playCard={(cardId, targetType, targetId) => {
                    console.log(`dropped card ${cardId} on ${targetType} ${targetId}`);
                    expendCard(cardId);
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
                type: 'passiveScan',
            },
            {
                id: 2,
                type: 'phasedBurstScan',
            },
            {
                id: 3,
                type: 'jam',
            },
        ],
        systemOrderByTarget: {
            target1: { order: [3, 2, 0, 4] },
        },
        scannedShipId: 'target1',
        scannedHull: { targetId: 'target1', health: 9, maxHealth: 14, shield: 70, maxShield: 80, shieldTuning: 'shieldTunedEnergy' },
        scannedHelm: {
            targetId: 'target1',
            power: 4,
            effects: [],
            activeManeuver: null,
            maneuverProgress: null,
            evasionChance: 0,
        },
        deliverySlot: 'phasedBurstScan',
        deflectorCard: {
            id: 4,
            type: 'deflectorCoherentGravitonPulse',
        },
        targets: [
            {
                id: 'target1',
                name: 'Enemy Ship 1',
                appearance: 'kite-scout',
                faction: 'raiders',
                motion: [
                    { time: 0, x: 100, y: 100, angle: 0 },
                    { time: 1000, x: 200, y: 100, angle: 0 },
                ],
            },
            {
                id: 'target2',
                name: 'Enemy Ship 2',
                appearance: 'swallowtail-interceptor',
                faction: 'raiders',
                motion: [
                    { time: 0, x: -100, y: 100, angle: 0 },
                    { time: 1000, x: 100, y: -100, angle: 0 },
                ],
            },
            {
                id: 'target3',
                name: 'Enemy Ship 3',
                appearance: 'sentry-drone',
                faction: 'raiders',
                motion: [
                    { time: 0, x: 100, y: 100, angle: 0 },
                    { time: 1000, x: 200, y: 100, angle: 0 },
                ],
            },
            {
                id: 'target4',
                name: 'Enemy Ship 4',
                appearance: 'dart-fighter',
                faction: 'raiders',
                motion: [
                    { time: 0, x: -100, y: 100, angle: 0 },
                    { time: 1000, x: 100, y: -100, angle: 0 },
                ],
            },
            {
                id: 'target5',
                name: 'Enemy Ship 5',
                appearance: 'hammerhead-cruiser',
                faction: 'raiders',
                motion: [
                    { time: 0, x: -100, y: 100, angle: 0 },
                    { time: 1000, x: 100, y: -100, angle: 0 },
                ],
            },
        ],
        power: 5,
        closeRevealedSystem: fn(),
    },
};

/** The fullest a scan gets, beside what the projector needs: two weapons, one with a modifier, and harmful effects. */
export const ScanningTactical: Story = {
    args: {
        ...UI.args,
        insight: 3,
        scannedHelm: null,
        scannedTactical: { ...Tactical_Full.args!.scannedTactical!, targetId: 'target1', aimedAtId: 'ours' },
        viewer: { shipId: 'ours', faction: 'player', relations: { raiders: RelationshipType.Hostile } },
        contactLabels: { target1: 'Alpha' },
        modifierSlot: 'phasedChronitonScan',
        deflectorCard: { id: 4, type: 'deflectorPhasedGravitonBurst' },
        identifiedVulnerability: 'deflectorCoherentAntiprotonBurst',
        canFindVulnerability: false,
    },
};

/** The engineer's scan is the only one that shows every system, and every effect. Its weak point is open, so the slots need nothing. */
export const ScanningEngineer: Story = {
    args: {
        ...ScanningTactical.args,
        scannedTactical: null,
        scannedEngineer: { ...Engineer_Effects.args!.scannedEngineer!, targetId: 'target1' },
        weakPoint: { damageBonus: 50, isOpen: true, progress: { startTime: Date.now() - 100_000, endTime: Date.now() + 200_000 } },
    },
};

/** Holding 2 Insight: Predictive Model and Catalyse can be played, but Eureka (which costs 3) can't. */
export const Insight: Story = {
    args: {
        ...UI.args,
        insight: 2,
        cards: [
            {
                id: 1,
                type: 'eureka',
            },
            {
                id: 2,
                type: 'predictiveModel',
            },
            {
                id: 3,
                type: 'catalyse',
            },
            {
                id: 5,
                type: 'deepScan',
            },
        ],
    },
};

/** Scanning nothing: the cards that need a scanned ship or system can't be played. */
export const NothingScanned: Story = {
    args: {
        ...UI.args,
        insight: 5,
        scannedShipId: null,
        scannedHull: null,
        scannedHelm: null,
        cards: Insight.args?.cards,
    },
};

const playCard = fn();

/** The deflector's card is small, so it zooms to the size of a focused card in the hand, over the slots, until something else is focused. It's played from there like any other. */
export const PlayingTheDeflector: Story = {
    args: UI.args,
    render: args => <Component {...args} playCard={playCard} />,
    beforeEach: () => {
        playCard.mockClear();
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const { name } = getCardDefinition('deflectorCoherentGravitonPulse');
        const deflector = within(canvas.getByRole('region', { name: 'Projector' }));

        // The copy that stays behind while it's dragged isn't read out as well.
        await expect(deflector.getAllByRole('heading', { name })).toHaveLength(1);

        for (const [width, height] of [[320, 568], [390, 844]]) {
            await setViewport(width, height);
            const fullHeight = 16 * parseFloat(getComputedStyle(document.documentElement).fontSize);

            const face = deflector.getByRole('heading', { name }).closest<HTMLElement>('[tabindex="0"]')!;
            // How big it is next to a full size card, once it's finished zooming.
            const getSize = async () => {
                await Promise.all(face.parentElement!.getAnimations().map(animation => animation.finished));
                return face.getBoundingClientRect().height / fullHeight;
            };
            await expect(await getSize()).toBeLessThan(0.85);

            await userEvent.click(face);
            await expect(await getSize()).toBeCloseTo(1);

            // All of it is on the screen, along with its button.
            const { left, top } = face.getBoundingClientRect();
            await expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
            const playButton = deflector.getByRole('button', { name: `Play ${name}` });
            await expect(playButton.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);

            // Focusing its button keeps it zoomed in, and picking it up puts it back down.
            await userEvent.keyboard('{Enter}');
            await expect(playButton).toHaveFocus();
            await expect(await getSize()).toBeCloseTo(1);
            await userEvent.keyboard('{Enter}');
            await expect(await getSize()).toBeLessThan(0.85);

            // The ship can be tapped anywhere, including on its scan readout.
            const target = canvas.getByRole('button', { name: 'Enemy Ship 1, hostile' });
            const { x, y, width: targetWidth, height: targetHeight } = target.getBoundingClientRect();
            await expect(document.elementFromPoint(x + targetWidth / 2, y + targetHeight / 2)).toBe(target);
            await userEvent.click(target);
            await expect(playCard).toHaveBeenLastCalledWith(4, 'deflectorCoherentGravitonPulse', 'enemy', 'target1');
        }

        await expect(playCard).toHaveBeenCalledTimes(2);
    },
};
