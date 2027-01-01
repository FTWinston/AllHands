import { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { GameObjectInfo } from 'common-data/features/space/types/GameObjectInfo';
import { Keyframes } from 'common-data/features/space/types/Keyframes';
import { getTwinEngines, shipAppearances, type ObjectAppearance } from 'common-data/features/space/types/ObjectAppearance';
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

/** Everything drifts along together, at one unit a second. There's an hour either side of the hour it's for, as motion eases in from its first keyframe, and out to its last. */
function drift(x: number, y: number, angle: number) {
    return [-1, 0, 1, 2].map(hour => ({
        time: combatTime + hour * 3600000,
        x: x + hour * 3600 * Math.cos(angle),
        y: y - hour * 3600 * Math.sin(angle),
        angle,
    }));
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
    ['laserCannon', 'player', 'raider', 'miss'],
    ['laserArray', 'raider', 'player', 0],
    ['fusionTorpedo', 'player', 'cruiser', 0],
    ['quantumTorpedo', 'cruiser', 'player', 6],
    ['plasmaTorpedo', 'fighter', 'player', 0],
    ['viralTorpedo', 'cruiser', 'player', 4],
    ['naniteTorpedo', 'raider', 'player', 4],
    ['laserArray', 'player', 'fighter', 'miss'],
    ['photonicCannon', 'player', 'raider', 5],
    ['tetryonPulse', 'cruiser', 'player', 3],
    ['ionProjector', 'player', 'raider', 0],
    ['scrambler', 'fighter', 'player', 'miss'],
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
            center={drift(0, 0, 0)}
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

/** Red alert at the same time: the hull warning has the top of the screen to itself. */
export const CombatWithEverything: Story = {
    render: args => (
        <CombatStory {...args} showLabels>
            <ObjectiveDisplay objective={{ type: 'protect', subject: 'Marrow' }} outcome="failure" />
            <CommsDisplay hail={{ speaker: 'Clinic Ship Marrow', text: 'We can\'t take much more of this.' }} prompt={null} />
            <LowHullWarning health={18} maxHealth={100} />
        </CombatStory>
    ),
};

/** Our ship holding a raider in its tractor beam, while a cruiser holds ours, for as long as they last: about 4 seconds of every 6. */
export const TractorBeam: Story = {
    render: function TractorBeamStory(args) {
        const weaponEffectsRef = useWeaponEffects(null);
        const [isHolding, setHolding] = useState(true);

        useEffect(() => {
            const timeout = setTimeout(() => setHolding(holding => !holding), isHolding ? 4000 : 2000);
            return () => clearTimeout(timeout);
        }, [isHolding]);

        const objects = {
            ...combatObjects,
            player: { ...combatObjects.player, tractorTargetId: isHolding ? 'raider' : '' },
            cruiser: { ...combatObjects.cruiser, tractorTargetId: isHolding ? 'player' : '' },
        } as Record<string, GameObjectInfo>;

        return (
            <Component
                {...args}
                center={drift(0, 0, 0)}
                objects={objects}
                viewer={{ shipId: 'player', faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};

/** Round and round in a circle, for a few minutes. */
function circle(x: number, y: number, radius: number, speed: number) {
    return Array.from({ length: 300 }, (_, second) => {
        const angle = second * speed / radius;
        return { time: combatTime + second * 1000, x: x + radius * Math.sin(angle), y: y + radius * Math.cos(angle), angle };
    });
}

function makeShip(id: string, appearance: ObjectAppearance, faction: string, motion: GameObjectInfo['motion']) {
    return { id, name: id, appearance, faction, motion } as GameObjectInfo;
}

const trailRelations = { raiders: RelationshipType.Hostile, traders: RelationshipType.Neutral, allies: RelationshipType.Friendly, strangers: RelationshipType.Unknown };

const trailObjects = Object.fromEntries([
    makeShip('player', 'chevron', 'player', circle(0, 0, 3, 2)),
    makeShip('raider', 'trimaran-cutter', 'raiders', circle(-10, -4, 3, 1.5)),
    makeShip('interceptor', 'swallowtail-interceptor', 'raiders', circle(10, -4, 3, 3)),
    makeShip('trader', 'ring-courier', 'traders', circle(-10, 5, 2.5, 1)),
    makeShip('ally', 'outrigger-pod-cruiser', 'allies', circle(10, 5, 2.5, 0.7)),
    makeShip('stranger', 'wedge-destroyer', 'strangers', circle(0, 7, 2, 0.4)),
].map(ship => [ship.id, ship]));

/** Ships leave trails from their engines, which fade over a few seconds: turquoise for our own, and otherwise by how each ship gets on with us. Slower ones leave thinner trails. */
export const EngineTrails: Story = {
    render: (args) => {
        const weaponEffectsRef = useWeaponEffects(null);

        return (
            <Component
                {...args}
                center={[{ time: combatTime, x: 0, y: 1 }]}
                objects={trailObjects}
                viewer={{ shipId: 'player', faction: 'player', relations: trailRelations }}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};

const twinEngined = (['chevron', ...shipAppearances] as const).filter(appearance => getTwinEngines(appearance));

const twinEngineObjects = Object.fromEntries(twinEngined.map((appearance, i) => {
    const x = (i % 5 - 2) * 5;
    const y = (Math.floor(i / 5) - 1.5) * 4;
    return [appearance, makeShip(appearance, appearance, 'raiders', drift(x, y, 0))];
}));

/** Every design with an engine on each side, to check that they're where its drawing has them. */
export const TwinEngines: Story = {
    render: (args) => {
        const weaponEffectsRef = useWeaponEffects(null);

        return (
            <Component
                {...args}
                center={drift(0, 0, 0)}
                objects={twinEngineObjects}
                viewer={{ shipId: null, faction: 'player', relations: trailRelations }}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
};

const shotTestWeapons = (Object.entries(cardDefinitions) as [CardType, CardDefinition][])
    .filter(([, definition]) => definition.targetType === 'weapon-slot')
    .map(([type]) => type);

const weaponColorObjects = Object.fromEntries(shotTestWeapons.flatMap((weapon, i) => {
    const x = i % 2 === 0 ? -9 : 2;
    const y = Math.floor(i / 2) * 1.7 - 7.5;
    return [
        [weapon, { ...makeShip(weapon, 'dart-fighter', 'player', drift(x, y, 0)), name: getWeaponVisual(weapon).label }],
        [`${weapon} target`, makeShip(`${weapon} target`, 'dart-fighter', 'raiders', drift(x + 7, y, 0))],
    ];
})) as Record<string, GameObjectInfo>;

/** Every weapon being fired at once, over and over, to check that they can be told apart. The lasers share a color. */
export const WeaponColors: Story = {
    render: function WeaponColorsStory(args) {
        const weaponEffectsRef = useWeaponEffects(null);

        useEffect(() => {
            const fire = () => {
                const startTime = Date.now();
                weaponEffectsRef.current.push(...shotTestWeapons.map(weapon => ({
                    type: 'shot' as const,
                    weapon,
                    sourceId: weapon,
                    targetId: `${weapon} target`,
                    startTime,
                })));
            };

            const interval = setInterval(fire, 1300);
            return () => clearInterval(interval);
        }, [weaponEffectsRef]);

        return (
            <Component
                {...args}
                center={drift(0, 0, 0)}
                objects={weaponColorObjects}
                viewer={{ shipId: null, faction: 'player', relations: trailRelations }}
                weaponEffectsRef={weaponEffectsRef}
            />
        );
    },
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
            center={drift(0, 0, 0)}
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
