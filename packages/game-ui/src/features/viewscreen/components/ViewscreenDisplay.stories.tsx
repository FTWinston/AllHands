import { GameObjectInfo, SystemSummariesInfo } from 'common-data/features/space/types/GameObjectInfo';
import { Keyframes } from 'common-data/features/space/types/Keyframes';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { WeaponEffect, projectileFlightTime } from 'common-data/features/space/types/WeaponEffect';
import { interpolatePosition } from 'common-data/features/space/utils/interpolate';
import { getWeaponVisual } from 'common-ui/features/spacemap/utils/weaponVisuals';
import { useLoopingKeyframes } from 'common-ui/hooks/useLoopingKeyframes';
import { useWeaponEffects } from 'common-ui/hooks/useWeaponEffects';
import { ComponentProps, RefObject, useEffect, useMemo, useState } from 'react';
import { fn } from 'storybook/test';
import { setCombatLabels } from '../utils/combatEffectSettings';
import { setAutoZoom } from '../utils/viewSettings';
import { CommsDisplay } from './CommsDisplay';
import { LowHullWarning } from './LowHullWarning';
import { ObjectiveDisplay } from './ObjectiveDisplay';
import { ViewscreenDisplay as Component } from './ViewscreenDisplay';
import { WeakPointWarning } from './WeakPointWarning';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'game-ui/Viewscreen Display',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        showMenu: fn(),
    },
    // It's remembered between stories, and most have something to show at the usual zoom.
    beforeEach: () => setAutoZoom(false),
    render: (args) => {
        const [center, setCenter] = useState<Keyframes<Vector2D>>(() => ([
            { time: Date.now(), x: 0, y: 0 },
            { time: Date.now() + 5000, x: 5, y: 0 },
            { time: Date.now() + 10000, x: 5, y: 5 },
            { time: Date.now() + 15000, x: 0, y: 5 },
        ]));

        useLoopingKeyframes<Vector2D>(setCenter, 20000);

        const weaponEffectsRef = useWeaponEffects(null);

        return (
            <Component
                {...args}
                center={center}
                viewer={{ shipId: null, faction: null, relations: null }}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const UI: Story = {
    args: {
        objects: {},
    },
};

/** Red alert: the hull is close to failing. */
export const HullCritical: Story = {
    args: {
        objects: {},
        children: <LowHullWarning health={18} maxHealth={100} />,
    },
};

const systemSummary = { powerLevel: 3, health: 8, maxHealth: 8, side: null, weakPoint: null };
const systemSummaries: SystemSummariesInfo = {
    hull: systemSummary,
    reactor: systemSummary,
    helm: { ...systemSummary, side: 'stern' },
    science: { ...systemSummary, side: 'port' },
    tactical: { ...systemSummary, side: 'bow' },
    engineer: { ...systemSummary, side: 'starboard' },
};

/** A hostile deflector has opened a weak point in the ship's engines, and another is forming in its weapons. */
export const WeakPoints: Story = {
    args: {
        objects: {},
        children: (
            <WeakPointWarning
                systems={{
                    ...systemSummaries,
                    helm: { ...systemSummaries.helm, weakPoint: { damageBonus: 50, isOpen: true, progress: { startTime: Date.now() - 5_000, endTime: Date.now() + 15_000 } } },
                    tactical: { ...systemSummaries.tactical, weakPoint: { damageBonus: 100, isOpen: false, progress: { startTime: Date.now() - 1_000, endTime: Date.now() + 4_000 } } },
                }}
            />
        ),
    },
};

export const WithWeaponArcs: Story = {
    render: (args) => {
        const weaponEffectsRef = useWeaponEffects(null);

        // Cast is needed because `objects` here also carries the tacticalState/scienceState
        // fields that a real ship's GameObjectInfo would only expose via ShipInfo.
        const objects = useMemo(() => ({
            player: {
                id: 'player',
                name: 'Player',
                appearance: 'chevron',
                faction: 'player',
                motion: [
                    { time: Date.now(), x: 0, y: 0, angle: 0 },
                    { time: Date.now() + 5000, x: 5, y: 0, angle: Math.PI / 4 },
                    { time: Date.now() + 10000, x: 5, y: 5, angle: Math.PI / 2 },
                    { time: Date.now() + 15000, x: 0, y: 5, angle: (3 * Math.PI) / 4 },
                ],
                tacticalState: {
                    slots: [
                        { card: { id: 1, type: 'laserCannon' } },
                        { card: { id: 2, type: 'fusionTorpedo' } },
                    ],
                },
                scienceState: {
                    scannedTactical: {
                        targetId: 'enemy',
                        weaponSlots: [
                            { card: { id: 3, type: 'laserArray' } },
                        ],
                    },
                },
            },
            enemy: {
                id: 'enemy',
                name: 'Enemy',
                appearance: 'hammerhead-cruiser',
                faction: 'raiders',
                motion: [{ time: Date.now(), x: 6, y: -3, angle: Math.PI }],
            },
        }), []) as unknown as Record<string, GameObjectInfo>;

        return (
            <Component
                {...args}
                center={[{ time: Date.now(), x: 0, y: 0 }]}
                objects={objects}
                viewer={{ shipId: 'player', faction: 'player', relations: null }}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};

const cruiserPosition = { x: -8, y: -4 };

const combatTime = Date.now();

/** Everything drifts along together, slowly enough to stay on screen for as long as anyone's watching. */
function drift(x: number, y: number, angle: number) {
    return [
        { time: combatTime, x, y, angle },
        { time: combatTime + 3600000, x: x + 3600 * Math.cos(angle), y: y - 3600 * Math.sin(angle), angle },
    ];
}

const combatObjects = {
    player: { id: 'player', name: 'Player', appearance: 'chevron', faction: 'player', motion: drift(0, 0, 0) },
    raider: { id: 'raider', name: 'Raider', appearance: 'trident-raider', faction: 'raiders', motion: drift(8, 4, 0) },
    cruiser: { id: 'cruiser', name: 'Cruiser', appearance: 'hammerhead-cruiser', faction: 'raiders', motion: drift(cruiserPosition.x, cruiserPosition.y, 0) },
    fighter: { id: 'fighter', name: 'Fighter', appearance: 'dart-fighter', faction: 'raiders', motion: drift(7, -5, 0) },
} as unknown as Record<string, GameObjectInfo>;

type Shot = [weapon: string, source: string, target: string, damage: number | 'miss' | 'none'];

/** One of everything that can happen, in a loop. */
const combatScript: Shot[] = [
    ['laserCannon', 'player', 'raider', 0],
    ['laserArray', 'raider', 'player', 0],
    ['fusionTorpedo', 'player', 'cruiser', 0],
    ['quantumTorpedo', 'cruiser', 'player', 6],
    ['plasmaTorpedo', 'fighter', 'player', 0],
    ['viralTorpedo', 'cruiser', 'player', 4],
    ['logicBomb', 'raider', 'player', 4],
    ['laserArray', 'player', 'fighter', 'miss'],
    ['photonicCannon', 'player', 'raider', 5],
    ['fusionTorpedo', 'player', 'raider', 'miss'],
    ['deflectorPhasedPolaronBeam', 'player', 'cruiser', 'none'],
    ['deflectorCoherentTetryonPulse', 'player', 'raider', 'none'],
    ['deflectorInvertedAntiprotonBurst', 'player', 'fighter', 'none'],
    ['deflectorModulatedGravitonField', 'player', 'cruiser', 'none'],
];

function useScriptedCombat(effects: RefObject<WeaponEffect[]>) {
    useEffect(() => {
        let step = 0;

        const interval = setInterval(() => {
            const now = Date.now();

            if (step === combatScript.length) {
                step = 0;
                effects.current.push({
                    type: 'explosion',
                    sourceId: 'wreck',
                    appearance: 'wedge-destroyer',
                    position: { x: (now - combatTime) / 1000 - 9, y: 6, angle: 0.5 },
                    startTime: now,
                });
                return;
            }

            const [weapon, sourceId, targetId, damage] = combatScript[step++];

            effects.current.push({ type: 'shot', weapon, sourceId, targetId, missed: damage === 'miss' || undefined, startTime: now });

            if (typeof damage === 'number') {
                const flightTime = getWeaponVisual(weapon).kind === 'projectile' ? projectileFlightTime : 0;
                effects.current.push({ type: 'impact', sourceId, targetId, damage, startTime: now + flightTime });
            }
        }, 1800);

        return () => clearInterval(interval);
    }, [effects]);
}

const CombatStory = ({ showLabels, ...args }: ComponentProps<typeof Component> & { showLabels: boolean }) => {
    const weaponEffectsRef = useWeaponEffects(null);
    useScriptedCombat(weaponEffectsRef);

    useEffect(() => setCombatLabels(showLabels), [showLabels]);

    return (
        <Component
            {...args}
            center={[{ time: combatTime, x: 0, y: 0 }, { time: combatTime + 3600000, x: 3600, y: 0 }]}
            objects={combatObjects}
            viewer={{ shipId: 'player', faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
            weaponEffectsRef={weaponEffectsRef}
        />
    );
};

/** A fight, with one of everything: hits on shields and on the hull, misses, deflectors, and an explosion. */
export const Combat: Story = {
    render: args => <CombatStory {...args} showLabels={false} />,
};

/** The same fight, with the optional labels saying what's going on. */
export const CombatWithLabels: Story = {
    render: args => <CombatStory {...args} showLabels />,
};

/** A fight with someone speaking over comms, and the objective in the corner: everything a captain has to go on. */
export const CombatWithHailAndObjective: Story = {
    render: args => (
        <CombatStory {...args} showLabels>
            <ObjectiveDisplay objective={{ type: 'clear' }} outcome={null} />
            <CommsDisplay hail={{ speaker: 'Warden Cruiser Assize', text: 'Unregistered vessel. Transit duty is forty percent of cargo. Heave to for assessment.' }} prompt={null} />
        </CombatStory>
    ),
};

/** Red alert at the same time, with a weak point on the ship: the warnings share the top of the screen. */
export const CombatWithEverything: Story = {
    render: args => (
        <CombatStory {...args} showLabels>
            <ObjectiveDisplay objective={{ type: 'protect', subject: 'Marrow' }} outcome="failure" />
            <CommsDisplay hail={{ speaker: 'Clinic Ship Marrow', text: 'We can\'t take much more of this.' }} prompt={null} />
            <LowHullWarning health={18} maxHealth={100} />
            <WeakPointWarning
                systems={{ ...systemSummaries, helm: { ...systemSummaries.helm, weakPoint: { damageBonus: 50, isOpen: true, progress: { startTime: Date.now() - 5_000, endTime: Date.now() + 15_000 } } } }}
            />
        </CombatStory>
    ),
};

const warpOrder = ['fighter', 'cruiser', 'player'];

function useScriptedWarps(effects: RefObject<WeaponEffect[]>) {
    useEffect(() => {
        let step = 0;

        const interval = setInterval(() => {
            const now = Date.now();
            const ship = combatObjects[warpOrder[step++ % warpOrder.length]];

            effects.current.push({
                type: 'warpAway',
                sourceId: ship.id,
                appearance: ship.appearance,
                position: interpolatePosition(ship.motion, now),
                startTime: now,
            });
        }, 3000);

        return () => clearInterval(interval);
    }, [effects]);
}

const WarpAwayStory = (args: ComponentProps<typeof Component>) => {
    const weaponEffectsRef = useWeaponEffects(null);
    useScriptedWarps(weaponEffectsRef);

    useEffect(() => setCombatLabels(true), []);

    return (
        <Component
            {...args}
            center={[{ time: combatTime, x: 0, y: 0 }, { time: combatTime + 3600000, x: 3600, y: 0 }]}
            objects={combatObjects}
            viewer={{ shipId: 'player', faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
            weaponEffectsRef={weaponEffectsRef}
        />
    );
};

/**
 * Ships jumping to warp in turn: a small one, a big one, then our own. Each is hidden once it goes.
 * In the game it would then be gone for good, but here it's still there, so it comes back for the next round.
 */
export const WarpAway: Story = {
    render: args => <WarpAwayStory {...args} />,
};

const ghostObjects = {
    player: { id: 'player', name: 'Player', appearance: 'chevron', faction: 'player', motion: [{ time: combatTime, x: 0, y: 0, angle: 0 }] },
    raider: { id: 'raider', name: 'Raider', appearance: 'trident-raider', faction: 'raiders', motion: [{ time: combatTime, x: 8, y: 0, angle: Math.PI }] },
    ghost: { id: 'ghost', name: 'Player', appearance: 'chevron', faction: 'player', motion: [{ time: combatTime, x: 2, y: -3, angle: 0 }] },
} as unknown as Record<string, GameObjectInfo>;

/** A false contact left by the player's ship, as the player's own viewscreen shows it: see-through, with a dashed outline, and labelled. */
export const SensorGhostSeenByItsOwnSide: Story = {
    render: (args) => {
        const weaponEffectsRef = useWeaponEffects(null);
        const objects = useMemo(() => ({ ...ghostObjects, ghost: { ...ghostObjects.ghost, isSensorGhost: true } }), []);

        return (
            <Component
                {...args}
                center={[{ time: combatTime, x: 3, y: -1 }]}
                objects={objects}
                viewer={{ shipId: 'player', faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};

/** The same ghost, on the raider's viewscreen: just another ship of the player's faction, like the one it copies. */
export const SensorGhostSeenByAnEnemy: Story = {
    render: (args) => {
        const weaponEffectsRef = useWeaponEffects(null);

        return (
            <Component
                {...args}
                center={[{ time: combatTime, x: 3, y: -1 }]}
                objects={ghostObjects}
                viewer={{ shipId: 'raider', faction: 'raiders', relations: { player: RelationshipType.Hostile } }}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};

/** Two raiders that share a name, and an ally, as the crew labels them. */
const contactObjects = {
    player: { id: 'player', name: 'Player', appearance: 'chevron', faction: 'player', motion: [{ time: 0, x: 0, y: 0, angle: 0 }] },
    raider: { id: 'raider', name: 'Raider', appearance: 'kite-scout', faction: 'raiders', motion: [{ time: 0, x: 6, y: -3, angle: Math.PI }] },
    twin: { id: 'twin', name: 'Raider', appearance: 'kite-scout', faction: 'raiders', motion: [{ time: 0, x: 5, y: 4, angle: Math.PI }] },
    ally: { id: 'ally', name: 'Ally', appearance: 'chevron', faction: 'player', motion: [{ time: 0, x: -6, y: 3, angle: 0 }] },
    // Well off the viewscreen, so a crew targeting them gets an arrow at its edge rather than a reticle.
    farRaider: { id: 'farRaider', name: 'Raider', appearance: 'kite-scout', faction: 'raiders', motion: [{ time: 0, x: 60, y: -20, angle: Math.PI }] },
    farTwin: { id: 'farTwin', name: 'Raider', appearance: 'kite-scout', faction: 'raiders', motion: [{ time: 0, x: -40, y: 45, angle: 0 }] },
} as unknown as Record<string, GameObjectInfo>;

const contactLabels = { raider: 'Alpha', twin: 'Bravo', ally: 'Charlie', farRaider: 'Delta', farTwin: 'Echo' };

function contactStory(tacticalTargetId: string | undefined, scienceTargetId: string | undefined): Story {
    return {
        render: (args) => {
            const weaponEffectsRef = useWeaponEffects(null);

            return (
                <Component
                    {...args}
                    center={[{ time: 0, x: 0, y: 0 }]}
                    objects={contactObjects}
                    viewer={{ shipId: 'player', faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
                    contactLabels={contactLabels}
                    tacticalTargetId={tacticalTargetId}
                    scienceTargetId={scienceTargetId}
                    weaponEffectsRef={weaponEffectsRef}
                />
            );
        },
    };
}

/** Every contact has its label, whether or not combat labels are on, though two of them share a name. */
export const ContactLabels: Story = contactStory(undefined, undefined);

/** Tactical (yellow brackets) is aiming at one raider, and science (blue ring) is scanning the other. */
export const TargetedByTacticalAndScience: Story = contactStory('raider', 'twin');

/** Both crews are on the same contact, so it has both reticles, one inside the other. */
export const SameContactTargeted: Story = contactStory('twin', 'twin');

/** Tactical and science are each after a contact that's off the viewscreen, so each gets an arrow at the edge pointing towards it, with its label. */
export const OffscreenTargets: Story = contactStory('farRaider', 'farTwin');

/** Both crews are after the same contact off the viewscreen, so their arrows sit one inside the other. */
export const SameOffscreenTarget: Story = contactStory('farRaider', 'farRaider');

/** Six ships in a ring that's all well ahead of our own, as at the start of Quiet Running. */
const cordonObjects = {
    player: contactObjects.player,
    ...Object.fromEntries(Array.from({ length: 6 }, (_, index) => {
        const angle = index * Math.PI / 3;
        const motion = [{ time: 0, x: 70 + 28 * Math.cos(angle), y: 28 * Math.sin(angle), angle }];
        return [`picket${index}`, { ...contactObjects.raider, id: `picket${index}`, motion }];
    })),
} as unknown as Record<string, GameObjectInfo>;

/** The view shifts and zooms out to show everything, however far off it is, within reason. */
export const AutoZoom: Story = {
    beforeEach: () => setAutoZoom(true),
    render: (args) => {
        const weaponEffectsRef = useWeaponEffects(null);

        return (
            <Component
                {...args}
                center={cordonObjects.player.motion}
                objects={cordonObjects}
                viewer={{ shipId: 'player', faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
                contactLabels={{ picket0: 'Alpha', picket1: 'Bravo', picket2: 'Charlie', picket3: 'Delta', picket4: 'Echo', picket5: 'Foxtrot' }}
                tacticalTargetId="picket3"
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};

const visitorCycle = 16000;

/** A ship that comes in from far off, stays a while, then goes: the view eases out to show it, and back in once it has gone. */
export const AutoZoomAsAShipComesAndGoes: Story = {
    beforeEach: () => setAutoZoom(true),
    render: (args) => {
        const weaponEffectsRef = useWeaponEffects(null);
        const [visitor, setVisitor] = useState<GameObjectInfo>();

        useEffect(() => {
            const arrive = () => {
                const time = Date.now();
                setVisitor({ ...contactObjects.farRaider, motion: [{ time, x: 12, y: -40, angle: -Math.PI / 2 }, { time: time + 7000, x: 8, y: -8, angle: -Math.PI / 2 }] });
            };

            const timers = [setTimeout(arrive, 2000), setTimeout(() => setVisitor(undefined), 11000)];
            const interval = setInterval(() => timers.push(setTimeout(arrive, 2000), setTimeout(() => setVisitor(undefined), 11000)), visitorCycle);

            return () => {
                clearInterval(interval);
                timers.forEach(clearTimeout);
            };
        }, []);

        return (
            <Component
                {...args}
                center={contactObjects.player.motion}
                objects={visitor ? { player: contactObjects.player, raider: contactObjects.raider, farRaider: visitor } : { player: contactObjects.player, raider: contactObjects.raider }}
                viewer={{ shipId: 'player', faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
                contactLabels={contactLabels}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};
