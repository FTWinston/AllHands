import type { Room } from '@colyseus/sdk';
import type { ClientMessages } from 'engine/commands/messageTypes';
import type { GameState } from 'engine/state/GameState';

/** What's sent along with a type of message. That's nothing, if the server takes anything, as it then does nothing with it. */
type Content<TType extends keyof ClientMessages> = TType extends unknown
    ? unknown extends ClientMessages[TType] ? [] : [message: ClientMessages[TType]]
    : never;

/** A game that this client has joined. It can only be sent what the server has a command for, though the server still checks everything that it's sent. */
export interface ClientRoom extends Room<unknown, GameState> {
    send<TType extends keyof ClientMessages>(type: TType, ...content: Content<TType>): void;
}
