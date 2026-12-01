import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { useState } from 'react';
import { fn } from 'storybook/test';
import { useFakePowerAndCards } from '../../engineer/components/EngineerDisplay.stories';
import { getChargeValue } from '../utils/weaponCards';
import { TacticalDisplay as Component } from './TacticalDisplay';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';

/** Whether a card acts on a weapon once, without taking its modifier slot. */
const isInstant = (cardType: CardType) => {
    const definition = getCardDefinition(cardType);
    return definition.targetType === 'weapon' && !!definition.instant;
};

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
                            type: 'phaserStrip',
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
                playCard={(cardId, cardType, targetType, targetId) => {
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
                    } else if (targetType === 'weapon' && !isInstant(cardType)) {
                        // An instant card does what it does without taking the weapon's modifier slot.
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
                type: 'phaserCannon',
            },
            {
                id: 2,
                type: 'subCritical',
            },
            {
                id: 3,
                type: 'ionicSurge',
            },
            {
                id: 4,
                type: 'weaponOvercharge',
            },
            {
                id: 5,
                type: 'photonTorpedo',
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
                    type: 'phaserStrip',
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

/** Lock held on the first target, and instant cards in hand, which can still be played on the modified weapon. Power Cell adds 5 charge when dropped on a meter. */
export const LockAndInstantCards: Story = {
    args: {
        ...UI.args,
        cards: [
            { id: 1, type: 'powerCell' },
            { id: 2, type: 'hotSwap' },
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
                card: { id: 7, type: 'phaserCannon' },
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

/** A Tractor Beam active on the first target, draining its charge, with cards in hand to keep it up by dropping them on its meter. */
export const ActiveTractorBeam: Story = {
    args: {
        ...UI.args,
        cards: [
            { id: 1, type: 'powerCell' },
            { id: 2, type: 'phaserStrip' },
            { id: 3, type: 'precisionFocus' },
            { id: 4, type: 'photonTorpedo' },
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
                card: { id: 8, type: 'phaserCannon' },
            },
        ],
        lockTargetId: 'target1',
        lockLevel: 1,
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
