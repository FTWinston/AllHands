import { contextBridge, ipcRenderer } from 'electron';
import type { ResolutionControls } from 'common-data/types/ResolutionState';
import type { ServerConfig } from 'common-data/types/ServerConfig';

const resolution: ResolutionControls = {
    getState: () => ipcRenderer.invoke('get-resolution-state'),
    onState: (listener) => {
        const handleState = (_event: unknown, state: Parameters<typeof listener>[0]) => listener(state);
        ipcRenderer.on('resolution-state', handleState);
        return () => {
            ipcRenderer.off('resolution-state', handleState);
        };
    },
    try: tried => ipcRenderer.invoke('try-resolution', tried),
    keep: () => ipcRenderer.invoke('keep-resolution'),
    undo: () => ipcRenderer.invoke('undo-resolution'),
};

contextBridge.exposeInMainWorld('electronAPI', {
    getClientConfig: () => ipcRenderer.invoke('get-client-config'),
    startServer: (configOverride?: Partial<ServerConfig>) => ipcRenderer.invoke('start-server', configOverride),
    stopServer: () => ipcRenderer.invoke('stop-server'),
    getSavedRun: () => ipcRenderer.invoke('get-saved-run'),
    quit: () => ipcRenderer.invoke('quit'),
    resolution,
});
