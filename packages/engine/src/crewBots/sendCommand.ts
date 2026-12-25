import { crewCommands, type CrewCommand } from 'src/commands/crewCommands';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { Campaign } from 'src/campaign/Campaign';
import type { RunRecorder } from 'src/runLog/RunRecorder';
import type { GameState } from 'src/state/GameState';
import type { PlayerShip } from 'src/state/PlayerShip';
import type { GameClient } from 'src/types/GameClient';

/** Stands in for a bot's connection, which only commands that reply would use. */
const noClient = { send: () => {} } as unknown as GameClient;

/** The crew commands, by whatever type a bot might send. */
const commands: Readonly<Partial<Record<string, CrewCommand<unknown>>>> = crewCommands;

/** Carries out a crew command as `GameRoom` does for a human player's, with the same checks. Returns whether it was accepted. */
export function sendCommand(state: GameState, campaign: Campaign, ship: PlayerShip, role: CrewRoleName, type: string, message: unknown, recorder?: RunRecorder): boolean {
    const command = commands[type];
    if (!command || (command.role && command.role !== role) || !command.accepts(message)) {
        throw new Error(`Bot sent a command the room would reject out of hand: ${type} ${JSON.stringify(message)} from ${role}`);
    }

    const noteResult = recorder?.commandSent(ship, role, type, message);
    const accepted = command.run({ state, campaign, client: noClient, ship, role, system: ship.getCrewSystem(role) }, message);
    noteResult?.(accepted);
    return accepted;
}
