import { Meta, StoryObj } from '@storybook/react';
import { getDefaultSystemSide, getSideAspect } from 'common-data/features/ships/types/SystemSide';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { vulnerabilityFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import crewStyles from 'common-ui/CrewColors.module.css';
import { HelmInfluences as HelmInfluencesComponent } from './HelmInfluences';
import { TacticalTarget as Component } from './TacticalTarget';

/** A timer that's a third of the way through as the story opens. */
const runningProgress = (duration: number) => ({ startTime: Date.now() - duration / 3, endTime: Date.now() + duration * 2 / 3 });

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
        name: 'Raider',
        relationship: RelationshipType.Hostile,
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
/**
 * A vulnerability science has found in the engines, on the ship's port side, seen from straight ahead.
 * Unlike a system, it can only be hit from off its own side, so it's obscured, though the engines' other side (the stern) isn't the far side.
 */
export const Vulnerability: Story = {
    args: {
        ...TacticalTarget.args,
        subTargets: [
            { id: 'tactical', system: 'tactical', aspect: getSideAspect('bow') },
            { id: 'helm:weakPoint', system: 'helm', aspect: getSideAspect('port'), arc: vulnerabilityFacingArc, weakPoint: { damageBonus: 50, isOpen: true, progress: runningProgress(20_000) } },
        ],
        targetAspect: getSideAspect('bow'),
    },
};

/** The same vulnerability seen from off the ship's port side, where it can be hit. */
export const VulnerabilityInReach: Story = {
    args: {
        ...Vulnerability.args,
        targetAspect: getSideAspect('port'),
    },
};

/** A weak point that a deflector has only just started opening. It can't be aimed at yet, even from the right side. */
export const VulnerabilityForming: Story = {
    args: {
        ...VulnerabilityInReach.args,
        subTargets: [
            { id: 'tactical', system: 'tactical', aspect: getSideAspect('bow') },
            { id: 'helm:weakPoint', system: 'helm', aspect: getSideAspect('port'), arc: vulnerabilityFacingArc, weakPoint: { damageBonus: 100, isOpen: false, progress: runningProgress(5_000) } },
        ],
    },
};

export const WithContactLabel: Story = {
    args: {
        ...TacticalTarget.args,
        name: 'Enemy Ship',
        contactLabel: 'Alpha',
    },
};

/** Someone to look after, rather than to fight. */
export const Friendly: Story = {
    args: {
        ...TacticalTarget.args,
        name: 'Clinic Ship Marrow',
        relationship: RelationshipType.Friendly,
        contactLabel: 'Alpha',
    },
};

export const Neutral: Story = {
    args: {
        ...Friendly.args,
        name: 'Warden Picket',
        relationship: RelationshipType.Neutral,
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

/** The target has Lock on our ship. */
export const LockedOnUs: Story = {
    args: {
        ...ScannedHull.args,
        lockLevelAgainstUs: 2,
    },
};

export const LockedBothWays: Story = {
    args: {
        ...Locked.args,
        lockLevelAgainstUs: 5,
    },
};

/** What the helm is doing, laid over the top of the drawing, with Lock held and the hull scanned: none of it is covered, and it doesn't move anything. */
export const HelmInfluences: Story = {
    args: {
        ...Locked.args,
        overlay: <HelmInfluencesComponent accuracy={20} evasionIgnoredId="Enemy-01" attackRunPower={1} workedSideTargetId="Enemy-01" workedSide="port" workedSideAccuracy={15} currentTargetId="Enemy-01" />,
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
