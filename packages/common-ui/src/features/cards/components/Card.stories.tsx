import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { expect, within } from 'storybook/test';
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
        type: 'eureka',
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

/** An uncommon card is marked with one diamond. */
export const UncommonTactical: Story = {
    args: {
        type: 'tractorBeam',
    },
    play: async ({ canvasElement }) => {
        const marker = within(canvasElement).getByRole('img', { name: 'Uncommon' });
        await expect(marker).toHaveTextContent('◆');
    },
};

/** A rare card is marked with two diamonds. */
export const RareTactical: Story = {
    args: {
        type: 'alphaStrike',
    },
    play: async ({ canvasElement }) => {
        const marker = within(canvasElement).getByRole('img', { name: 'Rare' });
        await expect(marker).toHaveTextContent('◆◆');
    },
};

/** A card that also costs Insight to play, as well as power. */
export const InsightCostScience: Story = {
    args: {
        type: 'eureka',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('img', { name: 'Costs 3 Insight' })).toHaveTextContent('3');
        await expect(canvas.getByText(/Insight/)).toBeInTheDocument();
    },
};

/** The same card when science hasn't enough Insight to play it, as the science display shows it. */
export const InsightCostScienceUnplayable: Story = {
    args: {
        type: 'eureka',
        disabled: true,
    },
};

/** A maneuver shows its evasion on the frame, a shield beside the number. */
export const EvasionHelm: Story = {
    args: {
        type: 'sharpTurn',
    },
    play: async ({ canvasElement }) => {
        const stat = within(canvasElement).getByRole('img', { name: 'Evasion 30' });
        await expect(stat).toHaveTextContent('30');
        await expect(stat).toHaveAttribute('title', 'Evasion 30');
    },
};

/** A maneuver with no evasion still says so, which is what sets it apart from one that dodges. */
export const NoEvasionHelm: Story = {
    args: {
        type: 'slowAndSteady',
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: 'Evasion 0' })).toHaveTextContent('0');
    },
};

/** Evasion with a modifier on it shows the modified number, as other parameters do. */
export const EvasionModifiedHelm: Story = {
    args: {
        type: 'sharpTurn',
        modifiers: { evasion: 10 },
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: 'Evasion 40' })).toHaveTextContent('40');
    },
};

/** Science's Flank Run is flown by the helm, so it has evasion on its frame too, and not in its text as well. */
export const EvasionScience: Story = {
    args: {
        type: 'plottedCourseManoeuvre',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('img', { name: 'Evasion 40' })).toBeInTheDocument();
        await expect(canvas.queryByText(/Evasion/)).toBeNull();
    },
};

/** A card that builds Momentum is marked with how much. */
export const MomentumGainedHelm: Story = {
    args: {
        type: 'burn',
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: 'Gains 2 Momentum' })).toHaveTextContent('+2');
    },
};

/** A card that spends Momentum is marked with how much. */
export const MomentumSpentHelm: Story = {
    args: {
        type: 'juke',
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: 'Spends 2 Momentum' })).toHaveTextContent('−2');
    },
};

/** A card that spends all the Momentum there is, and needs some. */
export const MomentumNeededHelm: Story = {
    args: {
        type: 'drift',
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: 'Needs 1 Momentum, and spends it' })).toHaveTextContent('1+');
    },
};

/** A card that does more with Momentum has the marker, without a number. */
export const MomentumScalesHelm: Story = {
    args: {
        type: 'punchIt',
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: 'Better with Momentum' })).toBeInTheDocument();
    },
};

/** A card that has nothing to do with Momentum has no marker. */
export const NoMomentumMarker: Story = {
    args: {
        type: 'strafe',
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).queryByRole('img', { name: /Momentum/ })).toBeNull();
    },
};
