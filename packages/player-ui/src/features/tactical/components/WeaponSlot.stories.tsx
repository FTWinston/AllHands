import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import crewStyles from 'common-ui/CrewColors.module.css';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { WeaponSlot as Component } from './WeaponSlot';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Tactical/WeaponSlot',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    render: args => (
        <div
            className={crewStyles.tactical}
            style={{ display: 'flex' }}
        >
            <Component {...args} />
        </div>
    ),
    args: {
        slotNumber: 1,
        modified: false,
        hasBeenFullyCharged: true,
        power: 3,
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

const decay = {
    startTime: Date.now(),
    endTime: Date.now() + 10000,
};

export const Empty: Story = {
    args: {
        id: 'slot1',
        card: null,
        charge: 0,
        hasBeenFullyCharged: false,
    },
};

export const WithCard: Story = {
    args: {
        id: 'slot2',
        hasBeenFullyCharged: false,
        charge: 0,
        card: {
            id: 5,
            type: 'laserArray',
        },
    },
};

export const PartlyCharged: Story = {
    args: {
        id: 'slot2',
        hasBeenFullyCharged: false,
        charge: 3,
        card: {
            id: 5,
            type: 'laserArray',
        },
    },
};

export const Modified: Story = {
    args: {
        id: 'slot2',
        modified: true,
        hasBeenFullyCharged: false,
        charge: 3,
        card: {
            id: 5,
            type: 'laserArray',
        },
    },
};

export const ModifiedWithExtraTraits: Story = {
    args: {
        id: 'slot2',
        modified: true,
        charge: 6,
        card: {
            id: 5,
            type: 'laserArray',
            extraTraits: {
                overloading: ExtraTraitType.RemoveOnPlay,
                hacking: ExtraTraitType.RemoveOnPlay,
            },
        },
        decay,
    },
};

export const Charged: Story = {
    args: {
        id: 'slot2',
        charge: 6,
        card: {
            id: 5,
            type: 'laserArray',
        },
        decay,
    },
};

/** A Laser Cannon (2 charge per shot) that has lost a point of charge since it was loaded: its meter shows 3 shots, and a point to spare. */
export const SpareCharge: Story = {
    args: {
        id: 'slot2',
        charge: 7,
        card: {
            id: 5,
            type: 'laserCannon',
        },
        decay,
    },
};

/** Capacitor Bypass gives a weapon a hair trigger: with charge for a shot, it's ready to fire, but can still be charged. */
export const HairTrigger: Story = {
    args: {
        id: 'slot2',
        charge: 5,
        hasBeenFullyCharged: false,
        modified: true,
        card: {
            id: 5,
            type: 'laserCannon',
            extraTraits: {
                hairTrigger: ExtraTraitType.RemoveOnPlay,
            },
        },
        firingSolution: {
            range: 5,
            relativeBearing: 0,
            targetAspect: 0,
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Ready: 2 shots')).toBeInTheDocument();
        await expect(canvas.getByText('Or keep charging')).toBeInTheDocument();
    },
};

/** A hair-trigger weapon that has fired a shot before it was full: that shot's charge is off its total, hatched red at the top of its meter. */
export const ExpendedCharge: Story = {
    args: {
        ...HairTrigger.args,
        charge: 3,
        expendedCharge: 2,
        modifiers: { totalCharge: -2 },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Ready: 1 shot')).toBeInTheDocument();
        await expect(canvas.getByTitle('Charge progress')).toHaveAttribute('aria-valuemax', '8');
    },
};

/** Precision Focus changes nothing in the weapon's text, so its accuracy is shown on its picture. */
export const MoreAccurate: Story = {
    args: {
        id: 'slot2',
        charge: 0,
        hasBeenFullyCharged: false,
        modified: true,
        card: {
            id: 5,
            type: 'laserCannon',
        },
        modifiers: { accuracy: 30 },
    },
    play: async ({ canvasElement }) => {
        // The card's there twice: in its slot, and to be dragged.
        await expect(within(canvasElement).getAllByText('+30% accuracy').length).toBeGreaterThan(0);
    },
};

/** At 5 power, a Laser Cannon, which costs 3, does 2 more damage a shot: in its text, and on its picture to say so. */
export const PoweredUp: Story = {
    args: {
        ...MoreAccurate.args,
        power: 5,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getAllByText('+2 damage').length).toBeGreaterThan(0);
        await expect(canvas.getAllByText('17').length).toBeGreaterThan(0);
    },
};

/** A Siege Lance costs 5, so however much power there is, it gets nothing from it. */
export const NoSparePower: Story = {
    args: {
        ...PoweredUp.args,
        card: {
            id: 5,
            type: 'siegeLance',
        },
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).queryByText(/damage$/)).toBeNull();
        await expect(within(canvasElement).getAllByText('90').length).toBeGreaterThan(0);
    },
};

/** Full Spread makes a weapon less accurate. */
export const LessAccurate: Story = {
    args: {
        ...MoreAccurate.args,
        modifiers: { accuracy: -25 },
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getAllByText('−25% accuracy').length).toBeGreaterThan(0);
    },
};

/** The target is out of range. Zooming in on the card says so, and its Fire button is disabled. */
export const CantFire: Story = {
    args: {
        id: 'slot2',
        charge: 6,
        card: {
            id: 5,
            type: 'laserArray',
        },
        decay,
        firingSolution: {
            range: 2000,
            relativeBearing: 0,
            targetAspect: 0,
        },
    },
    play: async ({ canvasElement }) => {
        await userEvent.click(canvasElement.querySelector('[data-card]')!);
        await expect(within(canvasElement).getByRole('button', { name: 'Fire Laser Array, out of range' })).toHaveAttribute('aria-disabled', 'true');
    },
};

/** With the target in arc and range, a charged weapon's Fire button is enabled. */
export const CanFire: Story = {
    args: {
        ...CantFire.args,
        firingSolution: {
            range: 2,
            relativeBearing: 0,
            targetAspect: 0,
        },
    },
    play: async ({ canvasElement }) => {
        await userEvent.click(canvasElement.querySelector('[data-card]')!);
        await expect(within(canvasElement).getByRole('button', { name: 'Fire Laser Array' })).not.toHaveAttribute('aria-disabled', 'true');
    },
};

/** An energised weapon, just loaded: already fully charged, and unable to take a modifier. */
export const Energised: Story = {
    args: {
        id: 'slot2',
        charge: 8,
        card: {
            id: 5,
            type: 'tractorBeam',
        },
        decay,
    },
};

/** An energised weapon that has lost most of its charge: as well as being ready to fire, it can be topped up. */
export const EnergisedRunningLow: Story = {
    args: {
        id: 'slot2',
        charge: 2,
        card: {
            id: 5,
            type: 'tractorBeam',
        },
        decay,
    },
};

/** A Tractor Beam that has been fired, active on its target: its charge drains a point a second, and as it's energised, cards can still be dropped on it as charge. It can't be fired again meanwhile. */
export const Active: Story = {
    args: {
        id: 'slot2',
        charge: 5,
        card: {
            id: 5,
            type: 'tractorBeam',
        },
        activeTargetId: 'target1',
        decay: {
            startTime: Date.now(),
            endTime: Date.now() + 1000,
        },
    },
};

/** A cumbersome weapon that has been fired, counting down to its shot while it holds its aim. It can't be fired again meanwhile. */
export const Aiming: Story = {
    args: {
        id: 'slot2',
        charge: 10,
        card: {
            id: 5,
            type: 'siegeLance',
        },
        decay,
        aim: {
            startTime: Date.now() + 100_000,
            endTime: Date.now() + 102_000,
        },
        firingSolution: {
            range: 5,
            relativeBearing: 0,
            targetAspect: 0,
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Aiming')).toBeInTheDocument();
        await expect(canvas.getByText(/^Hold aim: \d+\.\ds$/)).toBeInTheDocument();
        await userEvent.click(canvasElement.querySelector('[data-card]')!);
        await expect(canvas.getByRole('button', { name: 'Fire Siege Lance, already aiming' })).toHaveAttribute('aria-disabled', 'true');
    },
};

/** Weapons that can't fire, as the Hold Fire card says. */
export const HoldingFire: Story = {
    args: {
        id: 'slot2',
        charge: 6,
        card: {
            id: 5,
            type: 'laserArray',
        },
        decay,
        holdingFire: true,
    },
};

/** Science has hidden the ship, which firing would end, so a weapon that's ready counts down how long that lasts, in science's colour. It can still be fired. */
export const Hidden: Story = {
    args: {
        ...HoldingFire.args,
        holdingFire: false,
        firingSolution: { range: 5, relativeBearing: 0, targetAspect: 0 },
    },
    render: (args) => {
        const [hiddenUntil] = useState(() => Date.now() + 6000);
        return (
            <div className={crewStyles.tactical} style={{ display: 'flex' }}>
                <Component {...args} hiddenUntil={hiddenUntil} />
            </div>
        );
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText(/^Hidden: [56]s$/)).toBeInTheDocument();
        await expect(await canvas.findByText('Hidden: 4s', {}, { timeout: 3000 })).toBeInTheDocument();
        await userEvent.click(canvasElement.querySelector('[data-card]')!);
        await expect(canvas.getByRole('button', { name: 'Fire Laser Array' })).not.toHaveAttribute('aria-disabled', 'true');
        await expect(await canvas.findByText(/^Ready/, {}, { timeout: 6000 })).toBeInTheDocument();
    },
};
