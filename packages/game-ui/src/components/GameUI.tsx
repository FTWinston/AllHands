import { useRoomState } from '@colyseus/react';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { ServerAddress } from 'common-data/types/ServerAddress';
import { Button } from 'common-ui/components/Button';
import { ErrorBoundary } from 'common-ui/components/ErrorBoundary';
import { Screen } from 'common-ui/components/Screen';
import { TimeProviderContext } from 'common-ui/contexts/TimeProviderContext';
import { useDevTimeHotkeys } from 'common-ui/hooks/useDevTimeHotkeys';
import { classNames } from 'common-ui/utils/classNames';
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DevTools } from 'src/features/devtools/DevTools';
import { useRoomConnection } from 'src/hooks/useRoomConnection';
import { GameLobby } from '../features/lobby/GameLobby';
import { MenuSelector } from '../features/menus/MenuSelector';
import { GameMusicPlayer } from '../features/music/GameMusicPlayer';
import { StationToasts } from '../features/stationToasts/StationToasts';
import { useStationToasts } from '../features/stationToasts/useStationToasts';
import { Viewscreen } from '../features/viewscreen/Viewscreen';
import { useRejoinAfterLiveReload } from '../hooks/useRejoinAfterLiveReload';
import { useSavedRun } from '../hooks/useSavedRun';
import { useServerConnection } from '../hooks/useServerConnection';
import styles from './GameUI.module.css';
import type { ConnectionState } from 'common-data/types/ConnectionState';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';

export const GameUI = () => {
    const [connectionState, setConnectionState]
        = useState<ConnectionState>('disconnected');

    const [allowMultipleCrews, setAllowMultipleCrews] = useState(false);
    const [continueRun, setContinueRun] = useState(false);
    const [serverAddress, setServerAddress] = useState<ServerAddress>();

    const [serverType, setServerType, hostingFailed, failHosting] = useServerConnection(
        serverAddress,
        allowMultipleCrews,
        continueRun,
        setServerAddress,
        setConnectionState
    );

    const savedRun = useSavedRun(connectionState === 'disconnected');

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

    useRejoinAfterLiveReload(serverType, serverAddress, allowMultipleCrews, continueRun, (game) => {
        setAllowMultipleCrews(game.allowMultipleCrews);
        setContinueRun(game.continueRun);
        setServerType(game.serverType);
        if (game.serverType === 'remote') {
            setServerAddress(game.serverAddress);
        }
    });

    // Dev tools are only enabled at build time.
    const devTools = !!import.meta.env.DEV_TOOLS;

    useDevTimeHotkeys(room, devTools, serverState);

    // With DEV_START set, host a single-crew game straight away, rather than waiting at the main menu. Only the once, so leaving the game stays at the menu.
    const autoHosted = useRef(false);
    useEffect(() => {
        if (!devTools || autoHosted.current) {
            return;
        }

        autoHosted.current = true;
        window.electronAPI?.getClientConfig().then((config) => {
            if (config.autoHost) {
                setAllowMultipleCrews(false);
                setServerType('local');
            }
        });
    }, [devTools, setServerType]);

    // The menu covers the game while it's paused. With dev tools, though, pausing leaves the game on screen, so orders can be given while paused, and the menu is opened separately.
    const [menuOpen, setMenuOpen] = useState(false);
    const showPauseMenu = serverState === 'paused' && (!devTools || menuOpen);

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

    // An error that got past this component would unmount it, which stops the server, ending the game for everyone. So each screen's errors go no further than the screen.
    const containErrors = (screen: 'game' | 'lobby' | 'menu' | 'toasts', content: ReactNode) => (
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

        if (connectionState === 'disconnected') {
            return renderMenu();
        }

        if (connectionState === 'connected') {
            // The viewscreen also covers 'ended', where it shows the outcome.
            if (serverState === 'active' || serverState === 'paused' || serverState === 'ended') {
                const game = room && shipId && timeProvider && (
                    <TimeProviderContext.Provider value={timeProvider}>
                        <Viewscreen
                            room={room}
                            shipId={shipId}
                            // A game that's over can't be paused or resumed, so the only place left to go is the main menu.
                            showMenu={serverState === 'ended' ? disconnect : devTools ? openMenu : pause}
                            covered={showPauseMenu}
                            // Only a multi-crew game can be joined, rather than hosted.
                            newGame={serverType === 'local' && !allowMultipleCrews ? newGame : undefined}
                        >
                            {devTools && (
                                <DevTools room={room} encounters={devEncounters} paused={serverState === 'paused'} />
                            )}
                        </Viewscreen>
                    </TimeProviderContext.Provider>
                );

                if (game || showPauseMenu) {
                    // The game stays where it is under the pause menu. If it was removed, everything in it would start again on resuming, by fading in from black and repeating its alerts.
                    return (
                        <>
                            <div className={classNames(styles.game, showPauseMenu ? styles.covered : null)}>
                                {containErrors('game', game)}
                            </div>
                            {showPauseMenu && <div className={styles.pauseMenu}>{renderMenu()}</div>}
                            {containErrors('toasts', stationToasts)}
                        </>
                    );
                }

                console.warn(
                    'expected room, shipId & timeProvider to be set when serverState is active', {
                        room, shipId,
                    }
                );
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
        }

        // Whether connectionState is "connecting" or one of the expected/required props is missing, show "connecting" screen.
        return <Screen centered>Connecting…</Screen>;
    }

    function host(game: { allowMultipleCrews: boolean; continueRun: boolean }) {
        setAllowMultipleCrews(game.allowMultipleCrews);
        setContinueRun(game.continueRun);
        setServerType('local');
    }

    /** The main menu, or while in a game, the pause menu. */
    function renderMenu() {
        return containErrors('menu', (
            <MenuSelector
                isConnectedToGame={connectionState === 'connected'}
                hostingFailed={hostingFailed}
                failedJoin={serverType === 'remote' ? failedJoin : null}
                savedRun={savedRun}
                continueRun={() => host({ allowMultipleCrews: false, continueRun: true })}
                hostSingleCrewServer={() => host({ allowMultipleCrews: false, continueRun: false })}
                hostMultiCrewServer={() => host({ allowMultipleCrews: true, continueRun: false })}
                isSaved={serverType === 'local' && !allowMultipleCrews}
                joinServer={(address) => {
                    setServerType('remote');
                    setServerAddress(address);
                }}
                difficulty={difficulty}
                runDifficulty={runDifficulty}
                setDifficulty={setDifficulty}
                resolutionControls={window.electronAPI.resolution}
                resumeGame={resume}
                disconnect={disconnect}
                quit={window.electronAPI.quit}
            />
        ));
    }
};
