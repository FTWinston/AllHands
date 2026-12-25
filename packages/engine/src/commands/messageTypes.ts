import type { crewCommands } from './crewCommands';
import type { DevTools } from './DevTools';
import type { GameRoom } from '../classes/GameRoom';

/** What each command's message must be, by the type of message that sends it, going by what the command accepts. */
type MessagesFor<TCommands> = {
    readonly [TType in keyof TCommands]: TCommands[TType] extends { accepts(message: unknown): message is infer TMessage } ? TMessage : never;
};

/** What a crew member's client can ask of their ship, by the type of message. */
export type CrewMessages = MessagesFor<typeof crewCommands>;

/** What can be asked of the dev tools, by the type of message. */
export type DevMessages = MessagesFor<DevTools['commands']>;

/** What any client can ask of the room itself, by the type of message. */
export type RoomMessages = MessagesFor<GameRoom['commands']>;

/**
 * Everything that clients can send to the server, by the type of message.
 * It all comes from the commands themselves, so that a client can only ask for what there is, and only as it's asked for.
 * This is for the clients to import as a type, so that nothing of the engine ends up in them.
 */
export type ClientMessages = CrewMessages & DevMessages & RoomMessages;
