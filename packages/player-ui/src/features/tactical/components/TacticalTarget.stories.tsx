import { Meta, StoryObj } from '@storybook/react';
import { getDefaultSystemSide, getSideAspect } from 'common-data/features/ships/types/SystemSide';
import crewStyles from 'common-ui/CrewColors.module.css';
import { TacticalTarget as Component } from './TacticalTarget';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Tactical/Target',
    component: Component,
    render: (args) => {
        return (
            <ul className={crewStyles.tactical}>
                <Component
                    {...args}
                />
            </ul>
        );
    },
};

export default meta;

type Story = StoryObj<typeof meta>;

export const TacticalTarget: Story = {
    args: {
        id: 'Enemy-01',
        appearance: 'swallowtail-interceptor',
        targetNumber: 1,
        totalTargets: 3,
        subTargets: [{ id: 'helm', system: 'helm', aspect: getSideAspect('stern') }, { id: 'tactical', system: 'tactical', aspect: getSideAspect('bow') }],
    },
};

/**
 * Every crew system identified, each on its own side of the ship, with the target seen from straight ahead:
 * its engines, at the stern, are on its far side, so can't be aimed at.
 */
export const SystemSides: Story = {
    args: {
        ...TacticalTarget.args,
        subTargets: (['tactical', 'science', 'engineer', 'helm'] as const).map(system => ({ id: system, system, aspect: getSideAspect(getDefaultSystemSide(system)!) })),
        targetAspect: getSideAspect('bow'),
    },
};

/** The label the crew calls this contact by, beside its name, which another contact may share. */
export const WithContactLabel: Story = {
    args: {
        ...TacticalTarget.args,
        name: 'Enemy Ship',
        contactLabel: 'Alpha',
    },
};

export const ScannedHull: Story = {
    args: {
        ...TacticalTarget.args,
        scannedHull: { targetId: 'Enemy-01', health: 7, maxHealth: 12, shield: 55, maxShield: 80, shieldTuning: 'shieldTunedEnergy' },
    },
};

export const Locked: Story = {
    args: {
        ...ScannedHull.args,
        lockLevel: 3,
    },
};

export const ScannedHull_NoSubTargets: Story = {
    args: {
        ...ScannedHull.args,
        appearance: 'spiked-mine',
        subTargets: [],
        scannedHull: { targetId: 'Enemy-01', health: 12, maxHealth: 12, shield: 100, maxShield: 100, shieldTuning: null },
    },
};
