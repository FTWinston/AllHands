import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { getCardDefinition } from '../utils/getUiCardDefinition';
import { Card as Component } from './Card';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'common-ui/features/cards/Card',
    component: Component,
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Helm: Story = {
    args: {
        type: 'slowAndSteady',
    },
};

export const Tactical: Story = {
    args: {
        type: 'lowYield',
    },
};

export const Science: Story = {
    args: {
        type: 'exampleNoTarget',
    },
};

export const HighlightedHelm: Story = {
    args: {
        type: 'slowAndSteady',
        highlighted: true,
    },
};

export const DamagedTactical: Story = {
    args: {
        type: 'lowYield',
        extraTraits: {
            damaged: ExtraTraitType.Normal,
        },
    },
};

export const StabilisedTactical: Story = {
    args: {
        type: 'lowYield',
        extraTraits: {
            stabilised: ExtraTraitType.Normal,
        },
    },
};

export const CriticalTactical: Story = {
    args: {
        type: 'lowYield',
        extraTraits: {
            critical: ExtraTraitType.Normal,
        },
    },
};

/** A card on screen can turn into another, whose name is fitted to its width just as it is on a new card, even with a trait that's too long to wrap. */
export const TurningIntoAnother: Story = {
    args: {
        // Its description is short enough to be full size, which the next card's then starts at.
        type: 'pivot',
    },
    render: function Render(args) {
        const [type, setType] = useState(args.type);
        return (
            <>
                <div style={{ display: 'flex', gap: '1em' }}>
                    <Component type={type} />
                    <Component type="phasedChronitonScan" />
                </div>
                <button onClick={() => setType('phasedChronitonScan')}>Change</button>
            </>
        );
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await document.fonts.ready;

        await userEvent.click(canvas.getByRole('button', { name: 'Change' }));

        const getSizes = () => canvas.getAllByText(getCardDefinition('phasedChronitonScan').name).map(name => name.getBoundingClientRect().height);
        await waitFor(() => expect(getSizes()).toHaveLength(2));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const [changed, fresh] = getSizes();
        await expect(changed).toBeCloseTo(fresh, 0);
    },
};

/** An uncommon card is marked with one diamond. */
export const UncommonTactical: Story = {
    args: {
        type: 'quantumTorpedo',
    },
    play: async ({ canvasElement }) => {
        const marker = within(canvasElement).getByRole('img', { name: 'Uncommon' });
        await expect(marker).toHaveTextContent('◆');
    },
};

/** A rare card is marked with two diamonds. */
export const RareTactical: Story = {
    args: {
        type: 'phaserStrip',
    },
    play: async ({ canvasElement }) => {
        const marker = within(canvasElement).getByRole('img', { name: 'Rare' });
        await expect(marker).toHaveTextContent('◆◆');
    },
};
