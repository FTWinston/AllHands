import path from 'path';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { roomIdentifier } from 'common-data/utils/constants';
import compression from 'compression';
import { engineContent } from 'content/content.engine';
import { app as electronApp } from 'electron';
import express from 'express';
import { GameRoom } from './classes/GameRoom';
import { registerEngineContent } from './content/registerEngineContent';
import type { ServerConfig } from 'common-data/types/ServerConfig';

function getPlayerUiAppPath(): string {
    return electronApp.isPackaged
        ? path.join(process.resourcesPath, 'app', 'player-ui')
        : path.join(__dirname, '..', '..', 'player-ui', 'dist');
}

registerEngineContent(engineContent);

export { getSavedRunInfo } from './savedRun/savedRunFile';

/** Starts serving the game, and returns what stops it again. Rejects if it can't be served, such as when something else is using the port. */
export async function startServer(config: ServerConfig) {
    const playerUiAppPath = getPlayerUiAppPath();
    console.log(`Serving content from ${playerUiAppPath}`);

    const transport = new WebSocketTransport({
        pingInterval: config.pingInterval,
    });

    const gameServer = new Server({
        // Colyseus would otherwise listen for errors that nothing caught, such as one while sending a patch, and close the whole app over them.
        gracefullyShutdown: false,
        transport,
        express: (app) => {
            app.use(express.json());
            app.use(compression());
            // Everything Vite puts in here has a hash of its contents in its name, so a phone that has it already needn't ask again.
            app.use('/assets', express.static(path.join(playerUiAppPath, 'assets'), { maxAge: '1y', immutable: true }));
            app.use(express.static(playerUiAppPath));
        },
    });

    gameServer.define(roomIdentifier, GameRoom, config);

    if (config.simulateLatencyMs > 0) {
        console.log(
            `Simulating ${config.simulateLatencyMs}ms latency on all connections`
        );
        gameServer.simulateLatency(config.simulateLatencyMs);
    }

    try {
        await new Promise<void>((resolve, reject) => {
            // Colyseus only looks out for errors once it's listening, so if it never can, it would leave us waiting forever.
            transport.server!.once('error', reject);
            gameServer.listen(config.httpPort).then(resolve, reject);
        });
    } catch (error) {
        await gameServer.gracefullyShutdown(false);
        throw error;
    }

    console.log(`Listening on http://${config.ipAddress}:${config.httpPort}`);

    return async () => {
        console.log('Stopping server...');
        await gameServer.gracefullyShutdown(false);
    };
}
