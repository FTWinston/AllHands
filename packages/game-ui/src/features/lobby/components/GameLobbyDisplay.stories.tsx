import { soloCrewIdentifier } from 'common-data/utils/constants';
import { expect, fn } from 'storybook/test';

import { GameLobbyDisplay } from './GameLobbyDisplay';

import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof GameLobbyDisplay> = {
    title: 'game-ui/Lobby',
    component: GameLobbyDisplay,
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component: 'Display component for the game lobby that shows crew status, QR code, and connection info.',
            },
        },
    },
    args: {
        disconnect: fn(),
        serverAddress: {
            ip: '192.168.1.100',
            port: 23552,
        },
        startCountdown: 0,
        difficulty: 'normal',
        setDifficulty: fn(),
        shipType: 'standard',
        setShipType: fn(),
        startsWithTutorial: true,
        setStartsWithTutorial: fn(),
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const SingleCrewEmpty: Story = {
    args: {
        crewId: soloCrewIdentifier,
        allowMultipleCrews: false,
        helmState: 'unoccupied',
        tacticalState: 'unoccupied',
        scienceState: 'unoccupied',
        engineerState: 'unoccupied',
        numUnassigned: 0,
        isFull: false,
    },
    play: async ({ args, canvas, userEvent }) => {
        await expect(canvas.queryByText('Continuing saved game')).toBeNull();
        const tutorial = canvas.getByRole('checkbox', { name: 'Tutorial Shakedown Cruise' });
        await expect(tutorial).toBeChecked();
        await userEvent.click(tutorial);
        await expect(args.setStartsWithTutorial).toHaveBeenCalledTimes(1);
        await expect(args.setStartsWithTutorial).toHaveBeenCalledWith(false);
    },
};

/** Partway through a game, the ship can't be changed, and it's too late for the tutorial, even though it's still ticked for the next new game. */
export const ContinuingSavedGame: Story = {
    args: {
        ...SingleCrewEmpty.args,
        isContinued: true,
    },
    play: async ({ args, canvas }) => {
        await expect(canvas.getByText('Continuing saved game')).toBeInTheDocument();
        await expect(canvas.queryByRole('checkbox')).toBeNull();
        await expect(canvas.queryByRole('button', { name: /^Ship/ })).toBeNull();
        await expect(canvas.getByRole('combobox', { name: 'Difficulty' })).toBeEnabled();
        await expect(args.setStartsWithTutorial).not.toHaveBeenCalled();
    },
};

export const SingleCrewPartiallyOccupied: Story = {
    args: {
        crewId: soloCrewIdentifier,
        allowMultipleCrews: false,
        helmState: 'occupied',
        tacticalState: 'occupied',
        scienceState: 'unoccupied',
        engineerState: 'unoccupied',
        numUnassigned: 1,
        isFull: false,
    },
};

export const SingleCrewFullyOccupied: Story = {
    args: {
        crewId: soloCrewIdentifier,
        allowMultipleCrews: false,
        helmState: 'occupied',
        tacticalState: 'occupied',
        scienceState: 'occupied',
        engineerState: 'occupied',
        isFull: true,
        startCountdown: 3,
    },
};

/** The countdown has finished, and the lobby is fading out. */
export const SingleCrewLaunching: Story = {
    args: {
        ...SingleCrewFullyOccupied.args,
        startCountdown: 0,
        launching: true,
    },
};

export const MultipleCrewEmpty: Story = {
    args: {
        crewId: 'ABC',
        allowMultipleCrews: true,
        helmState: 'unoccupied',
        tacticalState: 'unoccupied',
        scienceState: 'unoccupied',
        engineerState: 'unoccupied',
        numUnassigned: 0,
        isFull: false,
    },
};

export const MultipleCrewPartiallyOccupied: Story = {
    args: {
        crewId: 'ABC',
        allowMultipleCrews: true,
        helmState: 'occupied',
        tacticalState: 'unoccupied',
        scienceState: 'occupied',
        engineerState: 'unoccupied',
        numUnassigned: 1,
        isFull: false,
    },
};

export const MultipleCrewFullyOccupied: Story = {
    args: {
        crewId: 'ABC',
        allowMultipleCrews: true,
        helmState: 'occupied',
        tacticalState: 'occupied',
        scienceState: 'occupied',
        engineerState: 'occupied',
        numUnassigned: 0,
        isFull: true,
        startCountdown: 3,
    },
};
