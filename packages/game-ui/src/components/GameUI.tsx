import { useRoomState } from '@colyseus/react';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { ServerAddress } from 'common-data/types/ServerAddress';
import { Button } from 'common-ui/components/Button';
import { ErrorBoundary } from 'common-ui/components/ErrorBoundary';
import { Screen } from 'common-ui/components/Screen';
import { TimeProviderContext } from 'common-ui/contexts/TimeProviderContext';
import { useDevTimeHotkeys } from 'common-ui/hooks/useDevTimeHotkeys';
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { DevTools } from 'src/features/devtools/DevTools';
import { useRoomConnection } from 'src/hooks/useRoomConnection';
import { GameLobby } from '../features/lobby/GameLobby';
import { MenuSelector } from '../features/menus/MenuSelector';
import { GameMusicPlayer } from '../features/music/GameMusicPlayer';
import { StationToasts } from '../features/stationToasts/StationToasts';
import { useStationToasts } from '../features/stationToasts/useStationToasts';
import { Viewscreen } from '../features/viewscreen/Viewscreen';
import { useRejoinAfterLiveReload } from '../hooks/useRejoinAfterLiveReload';
import { useServerConnection } from '../hooks/useServerConnection';
import type { ConnectionState } from 'common-data/types/ConnectionState';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';

export const GameUI = () => {
    const [connectionState, setConnectionState]
        = useState<ConnectionState>('disconnected');

    const [allowMultipleCrews, setAllowMultipleCrews] = useState(false);
    const [serverAddress, setServerAddress] = useState<ServerAddress>();

    const [serverType, setServerType, hostingFailed, failHosting] = useServerConnection(
        serverAddress,
        allowMultipleCrews,
        setServerAddress,
        setConnectionState
    );

    // A game that's hosted here is joined directly. The address that phones use for it could be wrong, if it was set by hand, or change along with the network.
    const roomAddress = useMemo(
        () => serverAddress && serverType === 'local' ? { ...serverAddress, ip: '127.0.0.1' } : serverAddress,
        [serverAddress, serverType]
    );

    const [room, crewId, shipId, serverState, timeProvider, devEncounters, failedJoin] = useRoomConnection(roomAddress, setConnectionState);

    const disconnect = useCallback(() => {
        setServerType(undefined);
        setServerAddress(undefined);
    }, [setServerType, setServerAddress]);

    // There's no use in hosting a game that can't be joined from here.
    useEffect(() => {
        if (serverType === 'local' && failedJoin) {
            failHosting();
            setServerAddress(undefined);
        }
    }, [serverType, failedJoin, failHosting]);

    useRejoinAfterLiveReload(serverType, serverAddress, allowMultipleCrews, (game) => {
        setAllowMultipleCrews(game.allowMultipleCrews);
        setServerType(game.serverType);
        if (game.serverType === 'remote') {
            setServerAddress(game.serverAddress);
        }
    });

    // Dev tools are only enabled at build time.
    const devTools = !!import.meta.env.DEV_TOOLS;

    useDevTimeHotkeys(room, devTools, serverState);

    // With dev tools, pausing leaves the game on screen, so orders can be given while paused. The menu is then opened separately.
    const [menuOpen, setMenuOpen] = useState(false);

    useEffect(() => {
        if (serverState !== 'paused') {
            setMenuOpen(false);
        }
    }, [serverState]);

    const pause = useCallback(() => {
        room?.send('pause');
    }, [room]);

    const openMenu = useCallback(() => {
        setMenuOpen(true);
        if (serverState !== 'paused') {
            room?.send('pause');
        }
    }, [room, serverState]);

    const resume = useCallback(() => {
        room?.send('resume');
    }, [room]);

    // The server closes the finished game, and rejoining, as after any lost connection, leads to the lobby of a new one.
    const newGame = useCallback(() => {
        room?.send('newGame');
    }, [room]);

    const difficulty = useRoomState(room, state => state.difficulty) ?? 'normal';
    const runDifficulty = useRoomState(room, state => state.runDifficulty) ?? 'normal';
    const setDifficulty = useCallback((chosen: GameDifficulty) => {
        room?.send('difficulty', chosen);
    }, [room]);

    // Shown over the menu as well as the game, as the crew may have paused to wait for someone.
    const heldStations = useRoomState(room, ({ crews, gameStatus }) => {
        // There are no crews for a moment after joining, until the state arrives.
        const crew = crewId ? (crews as typeof crews | undefined)?.get(crewId) : undefined;
        return crew && (gameStatus === 'active' || gameStatus === 'paused') ? crewRoleNames.filter(role => crew[`${role}ClientId`]).join() : null;
    });
    const stationToasts = <StationToasts toasts={useStationToasts(heldStations ?? null)} paused={serverState === 'paused'} />;

    const showPausedGame = devTools && serverState === 'paused' && !menuOpen;

    // An error that got past this component would unmount it, which stops the server, ending the game for everyone. So each screen's errors go no further than the screen.
    const containErrors = (screen: 'game' | 'lobby' | 'menu', content: ReactNode) => (
        <ErrorBoundary
            key={screen}
            suggestion={tryAgain => (
                <p>
                    <Button onClick={tryAgain}>Try again</Button>
                    {' '}
                    <Button
                        outlined
                        onClick={() => {
                            disconnect();
                            tryAgain();
                        }}
                    >
                        Quit to main menu
                    </Button>
                </p>
            )}
        >
            {content}
        </ErrorBoundary>
    );

    const music = (
        <GameMusicPlayer
            room={connectionState === 'connected' ? room : null}
            isReconnecting={connectionState === 'reconnecting'}
            shipId={shipId}
        />
    );

    return (
        <>
            {renderScreen()}
            {music}
        </>
    );

    function renderScreen() {
        if (connectionState === 'reconnecting') {
            return (
                <Screen centered>
                    <p>Reconnecting…</p>
                    <Button outlined onClick={disconnect}>Quit to main menu</Button>
                </Screen>
            );
        }

        if (connectionState === 'connected' && (serverState !== 'paused' || showPausedGame)) {
            // The viewscreen also covers 'ended', where it shows the outcome.
            if (serverState === 'active' || serverState === 'ended' || showPausedGame) {
                if (room && shipId && timeProvider) {
                    const children = devTools && (
                        <DevTools room={room} encounters={devEncounters} paused={serverState === 'paused'} />
                    );

                    return containErrors('game', (
                        <TimeProviderContext.Provider value={timeProvider}>
                            <Viewscreen
                                room={room}
                                shipId={shipId}
                                // A game that's over can't be paused or resumed, so the only place left to go is the main menu.
                                showMenu={serverState === 'ended' ? disconnect : devTools ? openMenu : pause}
                                // Only a multi-crew game can be joined, rather than hosted.
                                newGame={serverType === 'local' && !allowMultipleCrews ? newGame : undefined}
                            >
                                {children}
                                {stationToasts}
                            </Viewscreen>
                        </TimeProviderContext.Provider>
                    ));
                } else {
                    console.warn(
                        'expected room, shipId & timeProvider to be set when serverState is active', {
                            room, shipId,
                        }
                    );
                }
            } else if (serverState === 'setup') {
                if (serverAddress && room && crewId && serverType) {
                    return containErrors('lobby', (
                        <>
                            <GameLobby
                                serverAddress={serverAddress}
                                room={room}
                                crewId={crewId}
                                allowMultipleCrews={allowMultipleCrews}
                                disconnect={disconnect}
                            />
                            {devTools && (
                                <DevTools room={room} encounters={devEncounters} inLobby />
                            )}
                        </>
                    ));
                } else {
                    console.warn(
                        'expected serverAddress, room, crewId & serverType to be set when connectionState is setup', {
                            serverAddress, room, crewId, serverType,
                        }
                    );
                }
            } else {
                console.warn('unexpected serverState', serverState);
            }
        } else if (connectionState === 'disconnected' || serverState === 'paused') {
            return containErrors('menu', (
                <>
                    <MenuSelector
                        isConnectedToGame={connectionState === 'connected'}
                        hostingFailed={hostingFailed}
                        failedJoin={serverType === 'remote' ? failedJoin : null}
                        hostSingleCrewServer={() => {
                            setAllowMultipleCrews(false);
                            setServerType('local');
                        }}
                        hostMultiCrewServer={() => {
                            setAllowMultipleCrews(true);
                            setServerType('local');
                        }}
                        joinServer={(address) => {
                            setServerType('remote');
                            setServerAddress(address);
                        }}
                        difficulty={difficulty}
                        runDifficulty={runDifficulty}
                        setDifficulty={setDifficulty}
                        resumeGame={resume}
                        disconnect={disconnect}
                        quit={window.electronAPI.quit}
                    />
                    {connectionState === 'connected' && stationToasts}
                </>
            ));
        }

        // Whether connectionState is "connecting" or one of the expected/required props is missing, show "connecting" screen.
        return <Screen centered>Connecting…</Screen>;
    }
};
