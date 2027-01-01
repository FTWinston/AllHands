import { Meta, StoryObj } from '@storybook/react';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { SystemEffectInstance } from 'common-data/features/ships/types/SystemEffectDefinition';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import crewStyles from 'common-ui/CrewColors.module.css';
import { fn } from 'storybook/test';
import { ScienceTarget as Component } from './ScienceTarget';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Science/Target',
    component: Component,
    render: (args) => {
        return (
            <ul className={crewStyles.science}>
                <Component
                    {...args}
                />
            </ul>
        );
    },
};

export default meta;

type Story = StoryObj<typeof meta>;

/** A timer that's a third of the way through as the story opens. */
const runningProgress = (duration: number) => ({ startTime: Date.now() - duration / 3, endTime: Date.now() + duration * 2 / 3 });

const manyEffects: SystemEffectInstance[] = [
    { type: 'tetryonSaturation', progress: runningProgress(300_000), level: 30 },
    { type: 'hacked', progress: runningProgress(200_000), level: 1 },
    { type: 'antiprotonResidue', progress: runningProgress(400_000), level: 25 },
    { type: 'auxPower', progress: runningProgress(300_000) },
    { type: 'weakPoint', progress: runningProgress(300_000), level: 50 },
];

export const NoRevealedSystem: Story = {
    args: {
        id: 'Enemy-01',
        name: 'Enemy Ship',
        relationship: RelationshipType.Hostile,
        appearance: 'swallowtail-interceptor',
        targetNumber: 1,
        totalTargets: 3,
        systemOrder: [3, 2, 1, 4],
        closeRevealedSystem: fn(),
    },
};

/** Only one system has been identified so far: the others are still unknown, held as 0 in the scan order. */
export const PartlyIdentified: Story = {
    args: {
        ...NoRevealedSystem.args,
        systemOrder: [0, 3, 0, 0],
    },
};

/** The label the crew calls this contact by, beside its name, which another contact may share. */
export const WithContactLabel: Story = {
    args: {
        ...NoRevealedSystem.args,
        contactLabel: 'Alpha',
    },
};

/** Someone to look after, rather than to fight. */
export const Friendly: Story = {
    args: {
        ...NoRevealedSystem.args,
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

/** The label is on the scan readout too, once a system is revealed. */
export const Helm_WithContactLabel: Story = {
    args: {
        ...NoRevealedSystem.args,
        contactLabel: 'Bravo',
        scannedHelm: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            activeManeuver: null,
            maneuverProgress: null,
            evasionChance: 25,
        },
    },
};

export const ScannedHull: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedHull: { targetId: 'Enemy-01', health: 7, maxHealth: 12, shield: 55, maxShield: 80, shieldTuning: 'shieldTunedEnergy' },
    },
};

export const ScannedHull_NoShields: Story = {
    args: {
        ...NoRevealedSystem.args,
        appearance: 'quad-nacelle-courier',
        scannedHull: { targetId: 'Enemy-01', health: 2, maxHealth: 12, shield: 0, maxShield: 80, shieldTuning: null },
    },
};

export const Helm_NoManeuver: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedHelm: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            activeManeuver: null,
            maneuverProgress: null,
            evasionChance: 0,
        },
    },
};

export const Helm_HasManeuver: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedHelm: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            activeManeuver: {
                id: 42,
                type: 'slowAndSteady',
            },
            maneuverProgress: { startTime: Date.now() - 6000, endTime: Date.now() + 4000 },
            evasionChance: 5,
        },
    },
};

export const Helm_LongManeuverName: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedHelm: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            activeManeuver: {
                id: 42,
                type: 'lockOn',
            },
            maneuverProgress: { startTime: Date.now() - 1000, endTime: Date.now() + 9000 },
            evasionChance: 5,
        },
    },
};

/** As many effects as a system is ever likely to have at once. */
export const Helm_Effects: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedHelm: { ...Helm_HasManeuver.args!.scannedHelm!, effects: manyEffects, side: 'stern' },
    },
};

export const Engineer: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedEngineer: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            engineerTiles: [
                { system: 'hull', power: 1, health: 5, effects: [] },
                { system: 'reactor', power: 2, health: 4, effects: [] },
                { system: 'helm', power: 1, health: 3, effects: [] },
                { system: 'tactical', power: 3, health: 2, effects: [] },
                { system: 'engineer', power: 2, health: 1, effects: [] },
                { system: 'science', power: 0, health: 0, effects: [] },
            ],
        },
    },
};

/** The engineer's scan is the only one that shows the effects on the hull and reactor. */
export const Engineer_Effects: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedEngineer: {
            ...Engineer.args!.scannedEngineer!,
            engineerTiles: [
                { system: 'hull', power: 1, health: 5, effects: [{ type: 'irradiated', progress: runningProgress(300_000), level: 1 }] },
                { system: 'reactor', power: 2, health: 4, effects: [{ type: 'feedback', progress: null, level: 3 }] },
                { system: 'helm', power: 1, health: 3, effects: [], side: 'stern' },
                { system: 'tactical', power: 3, health: 2, effects: manyEffects, side: 'port' },
                { system: 'engineer', power: 2, health: 1, effects: [{ type: 'auxPower', progress: runningProgress(300_000) }] },
                { system: 'science', power: 0, health: 0, effects: [], side: 'bow' },
            ],
        },
    },
};

export const Tactical_NoWeapons: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedTactical: {
            targetId: 'Enemy-01',
            aimedAtId: '',
            power: 3,
            hand: null,
            effects: [],
            weaponSlots: [
                { id: 'slot-1', card: null, charge: 0, modifierCard: null },
                { id: 'slot-2', card: null, charge: 0, modifierCard: null },
            ],
        },
    },
};

export const Tactical_OneWeapon: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedTactical: {
            targetId: 'Enemy-01',
            aimedAtId: '',
            power: 3,
            hand: null,
            effects: [],
            weaponSlots: [
                { id: 'slot-1', card: { id: 3, type: 'laserArray' }, charge: 2, modifierCard: null },
                { id: 'slot-2', card: null, charge: 0, modifierCard: null },
            ],
        },
    },
};

export const Tactical_TwoWeapons: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedTactical: {
            targetId: 'Enemy-01',
            aimedAtId: '',
            power: 3,
            hand: null,
            effects: [],
            weaponSlots: [
                { id: 'slot-1', card: { id: 3, type: 'laserArray' }, charge: 2, modifierCard: 'overcharge' },
                { id: 'slot-2', card: { id: 4, type: 'fusionTorpedo' }, charge: 1, modifierCard: null },
            ],
        },
    },
};

export const Tactical_AimedAtUs: Story = {
    args: {
        ...Tactical_TwoWeapons.args,
        aimedAt: 'ownShip',
    },
};

/** Its weapons are aimed at someone else, who may need protecting. */
export const Tactical_AimedAtAnother: Story = {
    args: {
        ...Tactical_TwoWeapons.args,
        aimedAt: { name: 'Clinic Ship Marrow', contactLabel: 'Bravo' },
    },
};

export const Science_Empty: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedScience: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            scanSystem: null,
            deflectorCard: null,
        },
    },
};

export const Science_DeflectorCard: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedScience: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            scanSystem: null,
            deflectorCard: {
                id: 7,
                type: 'deflectorCoherentAntiprotonPulse',
            },
        },
    },
};

export const Science_ScanTarget: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedScience: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            deflectorCard: null,
            scanSystem: 'helm',
        },
    },
};

export const Science_Both: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedScience: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            deflectorCard: {
                id: 7,
                type: 'deflectorCoherentAntiprotonPulse',
            },
            scanSystem: 'engineer',
        },
    },
};

export const Science_Vulnerability: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedScience: {
            targetId: 'Enemy-01',
            power: 3,
            hand: null,
            effects: [],
            scanSystem: null,
            deflectorCard: null,
        },
        identifiedVulnerability: 'deflectorPhasedAntiprotonPulse',
    },
};

/** A deflector that matched two of the vulnerability's parts has a weak point forming, which tactical can't hit yet. */
export const Science_WeakPointForming: Story = {
    args: {
        ...Science_Vulnerability.args,
        weakPoint: { damageBonus: 50, isOpen: false, progress: runningProgress(5_000) },
        canFindVulnerability: false,
    },
};

/** The weak point is open, until its time runs out or a shot hits it. */
export const Science_WeakPointOpen: Story = {
    args: {
        ...Science_WeakPointForming.args,
        weakPoint: { damageBonus: 50, isOpen: true, progress: runningProgress(20_000) },
    },
};

export const Helm_HandRead: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedHelm: {
            ...Helm_HasManeuver.args!.scannedHelm!,
            hand: [
                { id: 51, type: 'strafe' },
                { id: 52, type: 'zigZag' },
                { id: 53, type: 'slowAndSteady' },
            ],
        },
    },
};

export const Helm_HandReadEmpty: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedHelm: {
            ...Helm_HasManeuver.args!.scannedHelm!,
            hand: [],
        },
    },
};

/** The most a scan of one system can show: what it's aimed at, two weapons, effects, a full hand with a damaged card, and a vulnerability. */
export const Tactical_HandAndVulnerability: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedTactical: {
            ...Tactical_TwoWeapons.args!.scannedTactical!,
            effects: manyEffects.slice(0, 3),
            hand: [
                { id: 61, type: 'fusionTorpedo' },
                { id: 62, type: 'laserArray', extraTraits: { damaged: ExtraTraitType.Normal } },
                { id: 63, type: 'overcharge' },
                { id: 64, type: 'fullSpread' },
                { id: 65, type: 'lowYield' },
            ],
        },
        aimedAt: { name: 'Clinic Ship Marrow', contactLabel: 'Bravo' },
        identifiedVulnerability: 'deflectorPhasedAntiprotonPulse',
    },
};

export const Engineer_HandRead: Story = {
    args: {
        ...NoRevealedSystem.args,
        scannedEngineer: {
            ...Engineer_Effects.args!.scannedEngineer!,
            hand: [
                { id: 71, type: 'auxPower' },
            ],
        },
    },
};
