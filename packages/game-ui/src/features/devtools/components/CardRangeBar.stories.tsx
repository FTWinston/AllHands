import { fn } from 'storybook/test';
import { CardRangeBar as Component } from './CardRangeBar';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'game-ui/Dev Tools/Card Range Bar',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        send: fn(),
        info: {
            cards: [
                { type: 'slowAndSteady', system: 'helm', status: 'pass' },
                { type: 'laserCannon', system: 'tactical', status: 'fail', note: 'Fires twice' },
                { type: 'laserArray', system: 'tactical' },
                { type: 'flare', system: 'tactical', status: 'skip' },
            ],
            currentIndex: 1,
            system: null,
            setup: { enemyMove: 'attackYou', enemiesFire: false, ally: true, damageSystems: false },
            extras: { loadWeapon: false, ally: false, damageSystems: false, enemiesFire: false, readyWeapons: [], targetsEvade: false, systemsIdentified: false, extraPower: 0, helpers: [] },
            active: true,
            progressFile: 'C:/all-hands/docs/card-range.json',
        },
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Failed: Story = {};

export const Untested: Story = {
    args: {
        info: {
            ...meta.args!.info!,
            currentIndex: 2,
        },
    },
};

export const WithHelpers: Story = {
    args: {
        info: {
            ...meta.args!.info!,
            cards: [
                ...meta.args!.info!.cards,
                { type: 'juke', system: 'helm' },
            ],
            currentIndex: 4,
            system: 'helm',
            extras: { loadWeapon: false, ally: false, damageSystems: false, enemiesFire: false, readyWeapons: [], targetsEvade: false, systemsIdentified: false, extraPower: 0, helpers: ['burn', 'zigZag'] },
        },
    },
};
