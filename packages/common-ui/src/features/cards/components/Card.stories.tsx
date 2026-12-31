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

/** The status effects that a card's text names are explained beside it, as its traits are. Each is only explained once. */
export const Keywords: Story = {
    args: {
        type: 'juke',
        showTraitDescriptions: true,
    },
    render: args => (
        <div style={{ display: 'flex', gap: '14em', padding: '1em' }}>
            <Component {...args} />
            <Component {...args} type="holdFire" />
        </div>
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getAllByRole('heading', { name: 'Momentum' })).toHaveLength(1);
        await expect(canvas.getAllByRole('heading', { name: 'Lock' })).toHaveLength(2);
        await expect(canvas.getAllByText(/^Shots at the locked ship are 10% more accurate per level/)).toHaveLength(2);
    },
};

/** A common card has one bronze pip lit of the three on its top border. */
export const CommonTactical: Story = {
    args: {
        type: 'lowYield',
    },
    play: async ({ canvasElement }) => {
        const marker = within(canvasElement).getByRole('img', { name: 'Common' });
        await expect(marker.children).toHaveLength(3);
    },
};

/** An uncommon card has two silver pips lit. */
export const UncommonTactical: Story = {
    args: {
        type: 'tractorBeam',
    },
    play: async ({ canvasElement }) => {
        const marker = within(canvasElement).getByRole('img', { name: 'Uncommon' });
        await expect(marker.children).toHaveLength(3);
    },
};

/** A rare card has all three pips lit, in gold. */
export const RareTactical: Story = {
    args: {
        type: 'alphaStrike',
    },
    play: async ({ canvasElement }) => {
        const marker = within(canvasElement).getByRole('img', { name: 'Rare' });
        await expect(marker.children).toHaveLength(3);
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

/** A maneuver shows its evasion on the frame, a zig-zag arrow beside the number. */
export const EvasionHelm: Story = {
    args: {
        type: 'sharpTurn',
    },
    play: async ({ canvasElement }) => {
        const stat = within(canvasElement).getByRole('img', { name: /^Evasion \d+%$/ });
        const evasion = stat.getAttribute('aria-label')!.replace('Evasion ', '');
        await expect(stat).toHaveTextContent(evasion);
        await expect(stat).toHaveAttribute('title', `Evasion ${evasion}`);
    },
};

/** A maneuver with no evasion still says so, which is what sets it apart from one that dodges. */
export const NoEvasionHelm: Story = {
    args: {
        type: 'slowAndSteady',
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: 'Evasion 0%' })).toHaveTextContent('0%');
    },
};

/** Evasion with a modifier on it shows the modified number, as other parameters do. */
export const EvasionModifiedHelm: Story = {
    args: {
        type: 'sharpTurn',
        modifiers: { evasion: 10 },
    },
    play: async ({ canvasElement }) => {
        // Sharp Turn's own evasion, with the modifier's 10 on top.
        const base = Number(getCardDefinition('sharpTurn').parameters['evasion']);
        await expect(within(canvasElement).getByRole('img', { name: `Evasion ${base + 10}%` })).toHaveTextContent(`${base + 10}%`);
    },
};

/** Science's Flank Run is flown by the helm, so it has evasion on its frame too, and not in its text as well. */
export const EvasionScience: Story = {
    args: {
        type: 'plottedCourseManeuver',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('img', { name: /^Evasion \d+%$/ })).toBeInTheDocument();
        await expect(canvas.queryByText(/Evasion/)).toBeNull();
    },
};

/** A card whose costs have been raised or lowered has an arrow by each, as they're read better in white than in the usual colours. */
export const ChangedCostsScience: Story = {
    args: {
        type: 'eureka',
    },
    render: args => (
        <div style={{ display: 'flex', gap: '3em', padding: '1em' }}>
            <Component {...args} modifiers={{ cost: 1, insightCost: 1 }} />
            <Component {...args} modifiers={{ cost: -1, insightCost: -1 }} />
        </div>
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const base = getCardDefinition('eureka').parameters['cost'] ?? 0;
        await expect(canvas.getByRole('img', { name: `Costs ${base + 1} power` })).toBeInTheDocument();
        await expect(canvas.getByRole('img', { name: `Costs ${base - 1} power` })).toBeInTheDocument();
    },
};

/** A card there isn't the power for has a dark, dashed cost, which a screen reader hears of too. */
export const UnaffordableHelm: Story = {
    args: {
        type: 'drift',
        sufficientPower: false,
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: /^Costs \d+ power, more than you have$/ })).toBeInTheDocument();
    },
};

/** A card that can't be played just now, other than for its cost (a helm card needing Momentum the ship hasn't got), keeps its look but is outlined in glowing red. */
export const BlockedHelm: Story = {
    args: {
        type: 'drift',
        blocked: true,
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('img', { name: /^Costs \d+ power, can't be played now$/ })).toBeInTheDocument();
    },
};

/** The 'unplayable' trait still greys a card out, which wins over the blocked outline. */
export const DisabledHelm: Story = {
    args: {
        type: 'drift',
        disabled: true,
        blocked: true,
    },
};
