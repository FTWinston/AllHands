import type { Client } from '@colyseus/core';
import type { ServerMessages } from 'common-data/types/ServerMessages';

/** What the room keeps about each client. */
export interface ClientData {
    type: 'ship' | 'crew';
    crewId: string;
    /** The token it rejoined with, until it's known to have heard that it did, and so to have its new one. */
    rejoinToken?: string;
}

/** Someone connected to the room: a viewscreen or a crew member. They can only be sent what clients know to listen for. */
export type GameClient = Client<{ userData: ClientData; messages: ServerMessages }>;
