import { Snapshot } from '@colyseus/react';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { WeaponSlotInfo } from 'common-data/features/space/types/GameObjectInfo';
import crewStyles from 'common-ui/CrewColors.module.css';
import { ComponentProps } from 'react';
import { setViewport } from 'src/utils/setViewport';
import { expect } from 'storybook/test';
import { WeaponSlots as Component } from './WeaponSlots';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Tactical/WeaponSlots',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

type Pair = Pick<ComponentProps<typeof Component>, 'slots'> & Partial<ComponentProps<typeof Component>>;

const slot = (id: string, extra: Partial<Snapshot<WeaponSlotInfo>>): Snapshot<WeaponSlotInfo> => ({
    id,
    card: { id: 1, type: 'laserCannon' },
    charge: 0,
    modified: false,
    hasBeenFullyCharged: false,
    ...extra,
});

const loaded = { charge: 8, hasBeenFullyCharged: true };
const tractorBeam = { card: { id: 2, type: 'tractorBeam' }, hasBeenFullyCharged: true, activeTargetId: 'target1' } as const;
const facing = { range: 5, relativeBearing: 0, targetAspect: 0 };

const pairs: Pair[] = [
    { slots: [slot('empty', { card: null }), slot('unmodified', {})] },
    { slots: [slot('charging', { modified: true, charge: 2 }), slot('spent', { hasBeenFullyCharged: true })] },
    { slots: [slot('noTarget', loaded), slot('active', { ...tractorBeam, charge: 5 })] },
    { slots: [slot('tooFar', loaded), slot('activeFull', { ...tractorBeam, charge: 8 })], firingSolution: { ...facing, range: 100 } },
    { slots: [slot('notFacing', loaded), slot('tractorReady', { ...tractorBeam, activeTargetId: '', charge: 8 })], firingSolution: { ...facing, relativeBearing: 3 } },
    { slots: [slot('aiming', { ...loaded, card: { id: 4, type: 'siegeLance' }, charge: 12, aim: { startTime: Date.now() + 100_000, endTime: Date.now() + 102_000 } }), slot('ready', loaded)], firingSolution: facing },
    { slots: [slot('hairTrigger', { card: { id: 5, type: 'laserCannon', extraTraits: { hairTrigger: ExtraTraitType.RemoveOnPlay } }, charge: 2, modified: true }), slot('ready', loaded)], firingSolution: facing },
    { slots: [slot('held', loaded), slot('heldEmpty', { card: null })], holdingFire: true },
    { slots: [slot('hidden', loaded), slot('hiddenCharging', { modified: true, charge: 2 })], firingSolution: facing, hiddenUntil: Date.now() + 999_000 },
];

/** Every status a weapon can have, on the smallest phone this is meant for. What to do about each has to fit beside the eject button, as it's no use cut short. */
export const EveryStatus: Story = {
    render: () => (
        <div className={crewStyles.tactical} style={{ height: 'var(--frame-height)', overflow: 'auto' }}>
            {pairs.map((pair, index) => <Component key={index} firingSolution={null} power={3} onEject={() => {}} {...pair} />)}
        </div>
    ),
    play: async ({ canvasElement }) => {
        await setViewport(320, 568);
        const texts = [...canvasElement.querySelectorAll<HTMLElement>('[class*="_statusTitle_"], [class*="_statusHint_"]')];
        await expect(texts).toHaveLength(pairs.length * 4);
        await expect(texts.filter(text => text.scrollWidth > text.clientWidth).map(text => text.textContent)).toEqual([]);
    },
};
