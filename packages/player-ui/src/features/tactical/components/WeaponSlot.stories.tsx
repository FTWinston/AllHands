import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import crewStyles from 'common-ui/CrewColors.module.css';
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
            type: 'phaserStrip',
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
            type: 'phaserStrip',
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
            type: 'phaserStrip',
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
            type: 'phaserStrip',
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
            type: 'phaserStrip',
        },
        decay,
    },
};

export const Rechargeable: Story = {
    args: {
        id: 'slot2',
        charge: 2,
        card: {
            id: 5,
            type: 'phaserStrip',
            extraTraits: {
                rechargeable: ExtraTraitType.RemoveOnPlay,
            },
        },
        decay,
    },
};

/** A Phaser Cannon (2 charge per shot) that has lost a point of charge since it was loaded: its meter shows 3 shots, and a point to spare. */
export const SpareCharge: Story = {
    args: {
        id: 'slot2',
        charge: 7,
        card: {
            id: 5,
            type: 'phaserCannon',
        },
        decay,
    },
};

export const CantFire: Story = {
    args: {
        id: 'slot2',
        charge: 6,
        card: {
            id: 5,
            type: 'phaserStrip',
        },
        decay,
        firingSolution: {
            range: 2000,
            relativeBearing: 0,
            targetAspect: 0,
        },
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

/** A Tractor Beam that has been fired, active on its target: its charge drains a point a second, and as it's rechargeable, cards can still be dropped on its meter. */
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

/** A cumbersome weapon that's in position, but hasn't held its aim for long enough to fire yet. */
export const Aiming: Story = {
    args: {
        id: 'slot2',
        charge: 10,
        card: {
            id: 5,
            type: 'siegeLance',
        },
        decay,
        targetId: 'target1',
        aimStartTimes: {},
        firingSolution: {
            range: 5,
            relativeBearing: 0,
            targetAspect: 0,
        },
    },
};

/** Weapons that can't fire, as the Hold Fire card says. */
export const HoldingFire: Story = {
    args: {
        id: 'slot2',
        charge: 6,
        card: {
            id: 5,
            type: 'phaserStrip',
        },
        decay,
        holdingFire: true,
    },
};
