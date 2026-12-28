import { useCallback, useEffect, useState } from 'react';

import type { ConnectionState } from 'common-data/types/ConnectionState';
import type { ServerAddress } from 'common-data/types/ServerAddress';

export type ServerType = 'local' | 'remote';

export function useServerConnection(
    serverAddress: ServerAddress | undefined,
    allowMultipleCrews: boolean,
    continueRun: boolean,
    setServerAddress: (value: ServerAddress) => void,
    setConnectionState: (value: ConnectionState) => void
) {
    const [serverType, setServerType] = useState<ServerType>();
    const [hostingFailed, setHostingFailed] = useState(false);

    /** Clearing the server type goes back to the main menu, and lets hosting be tried again. */
    const failHosting = useCallback(() => {
        setHostingFailed(true);
        setServerType(undefined);
    }, []);

    const isLocal = serverType === 'local';
    const isRemote = serverType === 'remote';

    useEffect(() => {
        if (!isLocal) {
            return;
        }

        const startHosting = async () => {
            setConnectionState('connecting');
            setHostingFailed(false);

            try {
                const startServerAddress = await window.electronAPI.startServer({
                    multiship: allowMultipleCrews,
                    continueRun,
                });
                setServerAddress(startServerAddress);
            } catch (error) {
                console.error('failed to start the server:', error);
                failHosting();
            }
        };

        startHosting();
        return () => {
            setConnectionState('disconnected');
            window.electronAPI.stopServer();
        };
    }, [isLocal, allowMultipleCrews, continueRun, setServerAddress, setConnectionState, failHosting]);

    useEffect(() => {
        if (!isRemote || !serverAddress) {
            return;
        }

        setConnectionState('connecting');
        setHostingFailed(false);

        return () => {
            setConnectionState('disconnected');
        };
    }, [isRemote, serverAddress, setServerAddress, setConnectionState]);

    return [serverType, setServerType, hostingFailed, failHosting] as const;
}
