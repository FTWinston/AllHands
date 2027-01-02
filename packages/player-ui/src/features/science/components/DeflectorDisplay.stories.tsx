import { TimeProviderContext } from 'common-ui/contexts/TimeProviderContext';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { setViewport } from 'src/utils/setViewport';
import { expect, within } from 'storybook/test';
import { DeflectorDisplay as Component } from './DeflectorDisplay';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Science/Projector',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Projector: Story = {
    args: {
        modifierSlot: null,
        substanceSlot: 'tetryonScan',
        deliverySlot: 'phasedBurstScan',
        availablePower: 3,
        deflectorCard: {
            id: 4,
            type: 'deflectorCoherentTetryonPulse',
        },
    },
};

/** A game clock that has stopped partway through the cooldown. */
const clock = { getServerTime: () => 6500 };

/** For a while after it's fired, a ring that fills takes the place of its card. Its slots can be loaded in the meantime. */
export const CoolingDown: Story = {
    args: {
        ...Projector.args,
        cooldown: { startTime: 0, endTime: 10_000 },
    },
    decorators: [
        Story => (
            <TimeProviderContext.Provider value={clock}>
                <Story />
            </TimeProviderContext.Provider>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await expect(canvas.getByRole('progressbar', { name: 'Projector cooling down' })).toHaveAttribute('aria-valuenow', '65');
        await expect(canvas.queryByText(getCardDefinition('deflectorCoherentTetryonPulse').name)).toBeNull();
        await expect(canvas.getByText('Tetryon')).toBeVisible();
    },
};

/** Science has found what the scanned system is weak to, so each slot shows what it needs, and the title what it would do so far. */
export const PartlyMatched: Story = {
    args: {
        ...Projector.args,
        scannedSystem: 'tactical',
        vulnerability: 'deflectorPhasedAntiprotonBurst',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await expect(canvas.getByRole('status')).toHaveTextContent('tactical weak: 1 of 3 +25%');
        await expect(canvas.getAllByText('Needs')).toHaveLength(2);
        await expect(canvas.getByText('Phased')).toBeVisible();
        await expect(canvas.getByText('Antiproton')).toBeVisible();
        await expect(canvas.getByText('Matched')).toBeVisible();

        // Even the longest fits beside the eject button, on the narrowest phone.
        await setViewport(320, 568);
        const need = canvas.getByText('Antiproton').getBoundingClientRect();
        const eject = canvas.getByRole('button', { name: /^Eject Tetryon Scan/ }).getBoundingClientRect();
        await expect(need.right).toBeLessThanOrEqual(eject.left);
    },
};

/** Any one part is enough to open a weak point, which isn't obvious until there is one. */
export const NoneMatched: Story = {
    args: {
        ...PartlyMatched.args,
        vulnerability: 'deflectorPhasedAntiprotonBeam',
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('status')).toHaveTextContent('tactical weak: match any part');
    },
};

/** Once it's fired, a weak point forms, which tactical can't hit yet. The slots go back to their usual labels. */
export const WeakPointForming: Story = {
    args: {
        ...PartlyMatched.args,
        weakPoint: { damageBonus: 50, isOpen: false, progress: { startTime: Date.now() - 1_000, endTime: Date.now() + 4_000 } },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await expect(canvas.getByRole('status')).toHaveTextContent('Weak point forming +50%');
        await expect(canvas.queryByText('Needs')).toBeNull();
        await expect(canvas.getByText('Substance')).toBeVisible();
    },
};

/** The weak point is open, until its time runs out or a shot hits it. */
export const WeakPointOpen: Story = {
    args: {
        ...WeakPointForming.args,
        weakPoint: { damageBonus: 50, isOpen: true, progress: { startTime: Date.now() - 10_000, endTime: Date.now() + 10_000 } },
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('status')).toHaveTextContent('Weak point open +50%');
    },
};
