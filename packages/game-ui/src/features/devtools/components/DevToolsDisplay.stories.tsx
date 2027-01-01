import { fn } from 'storybook/test';
import { DevToolsDisplay as Component } from './DevToolsDisplay';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'game-ui/Dev Tools',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        isOpen: true,
        addEffect: fn(),
        adjustTimeScale: fn(),
        serverTimeScale: 1,
        autoWin: false,
        setAutoWin: fn(),
        loadEncounter: fn(),
        goToCard: fn(),
        setCardRangeSystem: fn(),
        cardRange: {
            cards: [
                { type: 'slowAndSteady', system: 'helm', status: 'pass' },
                { type: 'laserCannon', system: 'tactical', status: 'fail', note: 'Fires twice' },
                { type: 'laserArray', system: 'tactical' },
                { type: 'flare', system: 'tactical', status: 'skip' },
            ],
            currentIndex: 2,
            system: null,
            setup: { enemyMove: 'attackYou', enemiesFire: false, ally: true, damageSystems: false },
            extras: { loadWeapon: false, ally: false, damageSystems: false, enemiesFire: false, readyWeapons: [], targetsEvade: false, systemsIdentified: false, extraPower: 0, helpers: [] },
            active: true,
            progressFile: 'C:/all-hands/docs/card-range.json',
        },
        encounters: [
            { id: 'skirmish', name: 'Skirmish', kind: 'combat', environment: 'deepSpace', objective: { type: 'clear' }, hasElite: true },
            { id: 'survive', name: 'Hold the Line', kind: 'combat', environment: 'asteroidField', objective: { type: 'survive', durationMs: 90000 }, hasElite: true },
            { id: 'repairStation', name: 'Repair station', kind: 'repair', hasElite: false },
            { id: 'bossA', name: 'Placeholder Boss A', kind: 'boss', environment: 'nebula', objective: { type: 'boss' }, hasElite: false },
        ],
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const DevTools: Story = {
    args: {

    },
};

export const Lobby: Story = {
    args: {
        inLobby: true,
    },
};
