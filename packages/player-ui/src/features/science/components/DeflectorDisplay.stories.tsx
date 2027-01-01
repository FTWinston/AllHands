import { TimeProviderContext } from 'common-ui/contexts/TimeProviderContext';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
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
