import { crewCommands } from 'src/commands/crewCommands';
import type { Client } from 'colyseus';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { Campaign } from 'src/campaign/Campaign';
import type { GameState } from 'src/state/GameState';
import type { PlayerShip } from 'src/state/PlayerShip';

/** Stands in for a bot's connection, which only commands that reply would use. */
const noClient = { send: () => {} } as unknown as Client;

/** Carries out a crew command as `GameRoom` does for a human player's, with the same checks. Returns whether it was accepted. */
export function sendCommand(state: GameState, campaign: Campaign, ship: PlayerShip, role: CrewRoleName, type: string, message: unknown): boolean {
    const command = crewCommands[type];
    if (!command || (command.role && command.role !== role) || !command.accepts(message)) {
        throw new Error(`Bot sent a command the room would reject out of hand: ${type} ${JSON.stringify(message)} from ${role}`);
    }

    return command.run({ state, campaign, client: noClient, ship, role, system: ship.getCrewSystem(role) }, message);
}
