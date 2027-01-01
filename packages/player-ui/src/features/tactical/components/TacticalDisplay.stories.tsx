import { TargetSubTargets } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { vulnerabilityFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { useState } from 'react';
import { setViewport } from 'src/utils/setViewport';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { useFakePowerAndCards } from '../../engineer/components/EngineerDisplay.stories';
import { getChargeValue } from '../utils/weaponCards';
import { TacticalDisplay as Component } from './TacticalDisplay';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Tactical/UI',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        onPause: fn(),
        viewer: { shipId: null, faction: 'player', relations: { raiders: RelationshipType.Hostile } },
    },
    render: (args) => {
        const { cards, expendCard, cardGeneration } = useFakePowerAndCards({
            ...args,
            cards: args.cards || [],
            createCard: (id: number) => {
                switch (Math.floor(Math.random() * 3)) {
                    case 0:
                        return {
                            id,
                            type: 'laserArray',
                        };
                    case 1:
                        return {
                            id,
                            type: 'lowYield',
                        };
                    default:
                        return {
                            id,
                            type: 'acquireLock',
                        };
                }
            },
        });

        const [slots, setSlots] = useState(args.slots || []);

        return (
            <Component
                {...args}
                cardGeneration={cardGeneration}
                cards={cards}
                playCard={(cardId, _cardType, targetType, targetId) => {
                    console.log(`dropped card ${cardId} on ${targetType} ${targetId}`);
                    expendCard(cardId);

                    if (targetType === 'any' as string && targetId.startsWith('charge:')) {
                        const card = cards.find(c => c.id === cardId);
                        const chargeValue = card ? getChargeValue(card) : 0;
                        setSlots(prevSlots => prevSlots.map((slot) => {
                            if (slot.id !== targetId.substring('charge:'.length) || !slot.card) {
                                return slot;
                            }
                            const totalCharge = getCardDefinition(slot.card.type).parameters.totalCharge ?? 0;
                            const charge = Math.min(totalCharge, slot.charge + chargeValue);
                            return { ...slot, charge, hasBeenFullyCharged: slot.hasBeenFullyCharged || charge >= totalCharge };
                        }));
                    } else if (targetType === 'weapon-slot') {
                        const card = cards.find(c => c.id === cardId) || null;
                        if (card) {
                            // An energised weapon comes in fully charged.
                            const definition = getCardDefinition(card.type);
                            const charge = definition.traits?.includes('energised') ? definition.parameters.totalCharge ?? 0 : 0;
                            setSlots(prevSlots => prevSlots.map(slot => slot.id === targetId ? { ...slot, card, modified: false, hasBeenFullyCharged: charge > 0, charge, activeTargetId: '' } : slot));
                        }
                    } else if (targetType === 'weapon') {
                        setSlots(prevSlots => prevSlots.map(slot => slot.id === targetId ? { ...slot, modified: true } : slot));
                    }
                }}
                ejectWeapon={(slotId) => {
                    console.log(`ejected weapon from ${slotId}`);
                    setSlots(prevSlots => prevSlots.map(slot => slot.id === slotId ? { ...slot, card: null, modified: false, hasBeenFullyCharged: false, charge: 0, activeTargetId: '' } : slot));
                }}
                slots={slots}
            />
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const UI: Story = {
    args: {
        cards: [
            {
                id: 1,
                type: 'laserCannon',
            },
            {
                id: 2,
                type: 'capacitorBypass',
            },
            {
                id: 3,
                type: 'ionicSurge',
            },
            {
                id: 4,
                type: 'overcharge',
            },
            {
                id: 5,
                type: 'fusionTorpedo',
            },
            {
                id: 6,
                type: 'lowYield',
            },
        ],
        slots: [
            {
                id: 'slot1',
                card: null,
                charge: 0,
                modified: false,
                hasBeenFullyCharged: false,
            },
            {
                id: 'slot2',
                modified: false,
                hasBeenFullyCharged: false,
                charge: 0,
                card: {
                    id: 5,
                    type: 'laserArray',
                },
                decay: {
                    startTime: Date.now(),
                    endTime: Date.now() + 10000,
                },
            },
        ],
        targets: [
            {
                id: 'target1',
                name: 'Enemy Ship 1',
                appearance: 'kite-scout',
                faction: 'raiders',
                motion: [
                    { time: 0, x: 100, y: 100, angle: 0 },
                    { time: 1000, x: 200, y: 100, angle: 0 },
                ],
            },
            {
                id: 'target2',
                name: 'Enemy Ship 2',
                appearance: 'swallowtail-interceptor',
                faction: 'raiders',
                motion: [
                    { time: 0, x: -100, y: 100, angle: 0 },
                    { time: 1000, x: 100, y: -100, angle: 0 },
                ],
            },
            {
                id: 'target3',
                name: 'Enemy Ship 3',
                appearance: 'sentry-drone',
                faction: 'raiders',
                motion: [
                    { time: 0, x: 100, y: 100, angle: 0 },
                    { time: 1000, x: 200, y: 100, angle: 0 },
                ],
            },
            {
                id: 'target4',
                name: 'Enemy Ship 4',
                appearance: 'dart-fighter',
                faction: 'raiders',
                motion: [
                    { time: 0, x: -100, y: 100, angle: 0 },
                    { time: 1000, x: 100, y: -100, angle: 0 },
                ],
            },
            {
                id: 'target5',
                name: 'Enemy Ship 5',
                appearance: 'hammerhead-cruiser',
                faction: 'raiders',
                motion: [
                    { time: 0, x: -100, y: 100, angle: 0 },
                    { time: 1000, x: 100, y: -100, angle: 0 },
                ],
            },
        ],
        scannedHull: { targetId: 'target1', health: 9, maxHealth: 14, shield: 70, maxShield: 80, shieldTuning: 'shieldTunedEnergy' },
        subTargetsByTarget: {
            target2: { subTargets: [] },
            target3: { subTargets: [{ id: 'helm', system: 'helm', aspect: Math.PI }] },
            target4: { subTargets: [{ id: 'engineer', system: 'engineer', aspect: 0 }, { id: 'tactical', system: 'tactical', aspect: Math.PI }] },
            target5: { subTargets: [{ id: 'hull', system: 'hull', aspect: 0 }, { id: 'tactical', system: 'tactical', aspect: -Math.PI / 2 }, { id: 'helm', system: 'helm', aspect: Math.PI }] },
        },
        power: 5,
        deckSize: 3,
        shipMotion: [
            { time: 0, x: 0, y: 0, angle: 0 },
            { time: 1000, x: 0, y: 0, angle: 0 },
        ],
        lockTargetId: '',
        lockLevel: 0,
    },
};

/**
 * Lock held on the first target, and modifiers in hand that can go on the untouched Photonic Cannon, or be spent as charge (Power Cell adds 3).
 * The Laser Cannon is modified, so it's charging: any card dropped anywhere on its slot charges it.
 */
export const LockAndChargeCards: Story = {
    args: {
        ...UI.args,
        cards: [
            { id: 1, type: 'powerCell' },
            { id: 2, type: 'autocharge' },
            { id: 3, type: 'precisionFocus' },
            { id: 4, type: 'acquireLock' },
            { id: 5, type: 'alphaStrike' },
            { id: 6, type: 'tractorBeam' },
        ],
        slots: [
            {
                id: 'slot1',
                modified: true,
                hasBeenFullyCharged: false,
                charge: 2,
                card: { id: 7, type: 'laserCannon' },
            },
            {
                id: 'slot2',
                modified: false,
                hasBeenFullyCharged: false,
                charge: 0,
                card: { id: 8, type: 'photonicCannon' },
            },
        ],
        lockTargetId: 'target1',
        lockLevel: 3,
    },
};

/** With no Lock, the cards that need it are outlined in red, and say what they need beside them once zoomed in, above what Lock is. Those that build it aren't. */
export const CardsNeedingLock: Story = {
    args: {
        ...UI.args,
        cards: [
            { id: 1, type: 'calledShot' },
            { id: 2, type: 'alphaStrike' },
            { id: 3, type: 'holdFire' },
        ],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvasElement.querySelector('[data-card="calledShot"]')!);
        await expect(await canvas.findByRole('button', { name: 'Play Called Shot, needs 1 lock' })).toBeInTheDocument();
        await expect(canvas.getByText('Needs 1 Lock')).toBeInTheDocument();
        await userEvent.click(canvasElement.querySelector('[data-card="alphaStrike"]')!);
        await expect(await canvas.findByRole('button', { name: 'Play Alpha Strike, needs 1 lock' })).toBeInTheDocument();
        await userEvent.click(canvasElement.querySelector('[data-card="holdFire"]')!);
        await expect(await canvas.findByRole('button', { name: 'Play Hold Fire' })).toBeInTheDocument();
    },
};

/**
 * The first target and the fourth have Lock on our ship. The first says so, and the tab at the right leads straight to the fourth.
 * From there, the tab at the left leads back to the first.
 */
export const LockedOnByOthers: Story = {
    args: {
        ...UI.args,
        lockTargetId: 'target1',
        lockLevel: 1,
        locksAgainst: { target1: 2, target4: 4 },
        contactLabels: { target1: 'Alpha', target4: 'Delta' },
        onTargetSelected: fn(),
    },
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Alpha Enemy Ship 1 has Lock on you, 2 of 5. Delta Enemy Ship 4 has Lock on you, 4 of 5.')).toBeInTheDocument();
        await expect(canvas.getAllByText('Locked on you')).toHaveLength(2);

        await userEvent.click(await canvas.findByRole('button', { name: 'Next target with Lock on you' }));
        await waitFor(() => expect(args.onTargetSelected).toHaveBeenLastCalledWith('target4'), { timeout: 3000 });

        // Nothing past it has Lock, so that way is just the next target.
        await expect(await canvas.findByRole('button', { name: 'Next target' })).toBeInTheDocument();
        await new Promise(resolve => setTimeout(resolve, 600));
        await userEvent.click(await canvas.findByRole('button', { name: 'Previous target with Lock on you' }));
        await waitFor(() => expect(args.onTargetSelected).toHaveBeenLastCalledWith('target1'), { timeout: 3000 });
    },
};

/** A Tractor Beam active on the first target, draining its charge, with cards in hand to keep it up by dropping them on its meter. */
export const ActiveTractorBeam: Story = {
    args: {
        ...UI.args,
        cards: [
            { id: 1, type: 'powerCell' },
            { id: 2, type: 'laserArray' },
            { id: 3, type: 'precisionFocus' },
            { id: 4, type: 'fusionTorpedo' },
        ],
        slots: [
            {
                id: 'slot1',
                modified: false,
                hasBeenFullyCharged: true,
                charge: 5,
                card: { id: 7, type: 'tractorBeam' },
                activeTargetId: 'target1',
                decay: {
                    startTime: Date.now(),
                    endTime: Date.now() + 1000,
                },
            },
            {
                id: 'slot2',
                modified: false,
                hasBeenFullyCharged: true,
                charge: 8,
                card: { id: 8, type: 'laserCannon' },
            },
        ],
        lockTargetId: 'target1',
        lockLevel: 1,
    },
};

/** Science has hidden the ship, so the weapon that's ready says for how long, and that firing ends it. The one still charging has nothing to give away yet. */
export const Hidden: Story = {
    args: {
        ...UI.args,
        cards: ActiveTractorBeam.args!.cards,
        slots: [
            {
                id: 'slot1',
                modified: false,
                hasBeenFullyCharged: true,
                charge: 3,
                card: { id: 7, type: 'fusionTorpedo' },
            },
            {
                id: 'slot2',
                modified: true,
                hasBeenFullyCharged: false,
                charge: 2,
                card: { id: 8, type: 'laserCannon' },
            },
        ],
        // Just behind where the first target ends up, and facing it.
        shipMotion: [
            { time: 0, x: 194, y: 100, angle: 0 },
            { time: 1000, x: 194, y: 100, angle: 0 },
        ],
        hiddenUntil: Date.now() + 999_000,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getAllByText(/^Hidden: /)).toHaveLength(1);
        await expect(canvas.getByText('Charging')).toBeInTheDocument();
    },
};

/** Shot results over the target display: a quick volley of hits on a system, one that the shields absorbed, and a miss at another target, which is named. */
export const ShotResults: Story = {
    args: {
        ...UI.args,
        persistentShotResults: true,
        shotResults: [
            { id: 1, outcome: 'hit', targetId: 'target1', system: 'helm', count: 3, expiresAt: Infinity },
            { id: 2, outcome: 'absorbed', targetId: 'target1', count: 1, expiresAt: Infinity },
            { id: 3, outcome: 'miss', targetId: 'target2', count: 1, expiresAt: Infinity },
        ],
    },
};

/** The helm is flying an evasive pattern, which makes the weapons less accurate, and an Attack Run adds power: badges over the target's drawing, with the weapon slots staying put. */
export const HelmHindersAccuracy: Story = {
    args: {
        ...ShotResults.args,
        persistentShotResults: false,
        shotResults: [],
        helmAccuracy: -25,
        helmAttackRunPower: 1,
    },
};

/** The helm is holding steady facing the target, and shadowing it from within its rear arc, so its evasion is ignored. */
export const HelmHelpsAccuracy: Story = {
    args: {
        ...ShotResults.args,
        persistentShotResults: false,
        shotResults: [],
        helmAccuracy: 20,
        helmEvasionIgnoredId: 'target1',
    },
};

/** Every helm badge at once, which must fit over the target at phone width, clear of its sub-targets and Lock. */
export const HelmEverything: Story = {
    args: {
        ...HelmHelpsAccuracy.args,
        helmAttackRunPower: 1,
        helmWorkedSideTargetId: 'target1',
        helmWorkedSide: 'port',
        helmWorkedSideAccuracy: 15,
    },
};

/**
 * All the targets go, and then there are new ones, as happens between encounters. That scrolls back to the first,
 * so the weapons have to be aimed at that too, whichever target was being shown before.
 */
export const TargetsReplaced: Story = {
    args: {
        ...UI.args,
        onTargetSelected: fn(),
    },
    render: function Render(args) {
        const [targets, setTargets] = useState(args.targets.slice(0, 2));

        return (
            <Component {...args} targets={targets} playCard={fn()} ejectWeapon={fn()}>
                <div style={{ position: 'absolute', top: 0, zIndex: 100 }}>
                    <button type="button" onClick={() => setTargets([])}>Remove targets</button>
                    <button type="button" onClick={() => setTargets(args.targets.slice(0, 2).map(target => ({ ...target, id: `new-${target.id}` })))}>Add targets</button>
                </div>
            </Component>
        );
    },
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);
        const [first, second] = args.targets;
        await waitFor(() => expect(args.onTargetSelected).toHaveBeenLastCalledWith(first.id));

        await userEvent.click(await canvas.findByRole('button', { name: 'Next target' }));
        await waitFor(() => expect(args.onTargetSelected).toHaveBeenLastCalledWith(second.id), { timeout: 3000 });

        await userEvent.click(canvas.getByRole('button', { name: 'Remove targets' }));
        await waitFor(() => expect(args.onTargetSelected).toHaveBeenLastCalledWith(''));
        // Long enough for it to have scrolled back.
        await new Promise(resolve => setTimeout(resolve, 200));

        await userEvent.click(canvas.getByRole('button', { name: 'Add targets' }));
        await waitFor(() => expect(args.onTargetSelected).toHaveBeenLastCalledWith(`new-${first.id}`));
        await expect(canvas.queryByRole('button', { name: 'Previous target' })).toBeNull();
    },
};

const crowdedSubTargets: TargetSubTargets = {
    subTargets: [
        { id: 'hull', system: 'hull', aspect: 0 },
        { id: 'tactical', system: 'tactical', aspect: -Math.PI / 2 },
        { id: 'helm', system: 'helm', aspect: Math.PI },
        { id: 'helm:weakPoint', system: 'helm', aspect: Math.PI / 2, arc: vulnerabilityFacingArc, weakPoint: { damageBonus: 50, isOpen: false, progress: null } },
        { id: 'science:weakPoint', system: 'science', aspect: Math.PI, arc: vulnerabilityFacingArc, weakPoint: { damageBonus: 100, isOpen: true, progress: null } },
    ],
};

/** As full as this screen gets, on the smallest phone it's meant for: every helm badge, Lock both ways, a scanned hull, and five targets, with five things to aim at on each. */
export const CrowdedOnASmallPhone: Story = {
    args: {
        ...HelmEverything.args,
        subTargetsByTarget: Object.fromEntries(UI.args!.targets!.map(target => [target.id, crowdedSubTargets])),
        slots: [
            {
                id: 'slot1',
                modified: false,
                hasBeenFullyCharged: true,
                charge: 5,
                card: { id: 7, type: 'tractorBeam' },
                activeTargetId: 'target1',
            },
            {
                id: 'slot2',
                modified: true,
                hasBeenFullyCharged: false,
                charge: 2,
                card: { id: 8, type: 'laserCannon' },
            },
        ],
        lockTargetId: 'target1',
        lockLevel: 3,
        locksAgainst: { target1: 2, target2: 1 },
    },
    play: async ({ canvasElement }) => {
        await setViewport(320, 568);

        const canvas = within(canvasElement);
        const target = within(canvas.getAllByRole('heading', { level: 2 })[0].closest('li')!);
        const badges = within(target.getByRole('list', { name: /Helm/ })).getAllByRole('listitem');
        const weakPoints = target.getAllByRole('button', { name: /^(Target |Weak point)/ });
        const readouts = ['Lock', 'Locked on you', 'Shields', 'Hull'].map(label => target.getByText(label).parentElement!);
        await expect([badges.length, weakPoints.length]).toEqual([4, 5]);

        const overlaps = (a: Element, b: Element) => {
            const [first, second] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
            // Those that only touch are fine, allowing for rounding.
            return first.left < second.right - 1 && second.left < first.right - 1 && first.top < second.bottom - 1 && second.top < first.bottom - 1;
        };
        const getCovered = () => [
            ...badges.flatMap(badge => [...weakPoints, ...readouts].filter(other => overlaps(badge, other))),
            ...readouts.flatMap(readout => weakPoints.filter(other => overlaps(readout, other))),
        ];
        // The readouts slide into place.
        await waitFor(() => expect(getCovered().map(element => element.getAttribute('aria-label') ?? element.textContent)).toEqual([]));
    },
};
