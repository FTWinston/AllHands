import type { ServerAddress } from 'common-data/types/ServerAddress';

/** An attempt to join a game that got nowhere. */
export type FailedJoin = {
    address: ServerAddress;
    /** Whether there's a game there, which wouldn't let us in, rather than none being found. */
    wasRefused: boolean;
};
