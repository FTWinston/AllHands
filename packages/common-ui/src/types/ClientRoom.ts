import type { Room } from '@colyseus/sdk';
import type { ServerMessages } from 'common-data/types/ServerMessages';
import type { ClientMessages } from 'engine/commands/messageTypes';
import type { GameState } from 'engine/state/GameState';

/** What's sent along with a type of message. That's nothing, if the server takes anything, as it then does nothing with it. */
type Content<TType extends keyof ClientMessages> = TType extends unknown
    ? unknown extends ClientMessages[TType] ? [] : [message: ClientMessages[TType]]
    : never;

/**
 * The game that a client has joined, with what it can send the server, and listen for from it, type-checked.
 * The server still checks everything that it's sent, as it can't know that it came from here.
 */
export interface ClientRoom extends Room<unknown, GameState> {
    send<TType extends keyof ClientMessages>(type: TType, ...content: Content<TType>): void;

    // Each returns a function that stops listening. The first is only here because every room has to have it.
    onMessage(type: '*', listener: (type: string | number, message: unknown) => void): () => void;
    onMessage<TType extends keyof ServerMessages>(type: TType, listener: (message: ServerMessages[TType]) => void): () => void;
}
