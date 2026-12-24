export type ConnectionState
    = | 'disconnected'
        | 'connecting'
        /** The connection was lost, and is being tried again. */
        | 'reconnecting'
        | 'connected';
