import { type ConnectionState } from 'common-data/types/ConnectionState';
import { soloCrewIdentifier } from 'common-data/utils/constants';
import { Button } from 'common-ui/components/Button';
import { ErrorBoundary } from 'common-ui/components/ErrorBoundary';
import { Screen } from 'common-ui/components/Screen';
import { TimeProviderContext } from 'common-ui/contexts/TimeProviderContext';
import { useDevTimeHotkeys } from 'common-ui/hooks/useDevTimeHotkeys';
import { useWakeLock } from 'common-ui/hooks/useWakeLock';
import { Suspense, useMemo, useState } from 'react';
import { CrewGameEnded } from '../features/gameEnded/CrewGameEnded';
import { GameLobby } from '../features/lobby/GameLobby';
import { JoinRefused } from '../features/rejoin/JoinRefused';
import { Rejoin } from '../features/rejoin/Rejoin';
import { PauseContext } from '../hooks/usePaused';
import { usePreloadedCrewUI } from '../hooks/usePreloadedCrewUI';
import { useRoomConnection } from '../hooks/useRoomConnection';
import { ConnectionNotice } from './ConnectionNotice';
import { LazyCrewUI } from './LazyCrewUI';
import { PausedBar } from './PausedBar';

const stationErrorSuggestion = (tryAgain: () => void) => (
    <>
        <p>If trying again doesn't help, reload to get back to the game.</p>
        <p>
            <Button onClick={tryAgain}>Try again</Button>
            {' '}
            <Button outlined onClick={() => window.location.reload()}>Reload</Button>
        </p>
    </>
);

export const PlayerUI = () => {
    const [connectionState, setConnectionState]
        = useState<ConnectionState>('connecting');

    const [room, crewId, shipId, role, serverState, timeProvider, devTools, refusal] = useRoomConnection(setConnectionState);

    useWakeLock();
    useDevTimeHotkeys(room, devTools, serverState);
    usePreloadedCrewUI(connectionState === 'connected');

    const pause = useMemo(
        () => room && serverState === 'paused' ? { canAct: devTools, resume: () => room.send('resume') } : null,
        [room, serverState, devTools]
    );

    if (connectionState === 'connected') {
        // Someone without a station in a game that's underway has to pick one.
        if (room && role === null && (serverState === 'active' || serverState === 'paused')) {
            return <Rejoin room={room} crewId={crewId} />;
        }

        // While paused, the crew can still read everything, so that they can take their time over it.
        if (serverState === 'active' || serverState === 'paused') {
            if (room && shipId && role && timeProvider) {
                return (
                    <TimeProviderContext.Provider value={timeProvider}>
                        <PauseContext.Provider value={pause}>
                            <Suspense fallback={<Screen centered>Loading…</Screen>}>
                                {/* An error that got past this component would leave the game, giving up this player's station. */}
                                <ErrorBoundary suggestion={stationErrorSuggestion}>
                                    <LazyCrewUI
                                        room={room}
                                        shipId={shipId}
                                        role={role}
                                    />
                                </ErrorBoundary>
                                <PausedBar />
                            </Suspense>
                        </PauseContext.Provider>
                    </TimeProviderContext.Provider>
                );
            } else {
                console.warn(
                    'expected room, shipId, role & timeProvider to be set when serverState is active', {
                        room, shipId, role,
                    }
                );
            }
        } else if (serverState === 'setup') {
            if (room && crewId) {
                return (
                    <GameLobby
                        room={room}
                        crewId={crewId}
                        role={role}
                    />
                );
            } else {
                console.warn(
                    'expected room & crewId to be set when serverState is setup', {
                        room, crewId,
                    }
                );
            }
        } else if (serverState === 'ended') {
            if (room) {
                return <CrewGameEnded room={room} canPlayAgain={crewId === soloCrewIdentifier} />;
            } else {
                console.warn('expected room to be set when serverState is ended');
            }
        } else {
            console.warn('unexpected serverState', serverState);
        }
    } else if (refusal) {
        return <JoinRefused refusal={refusal} />;
    } else if (connectionState === 'reconnecting') {
        return <ConnectionNotice text="Reconnecting…" />;
    }

    // Whether connectionState is "connecting" or one of the expected/required props is missing, show "connecting" screen.
    return <ConnectionNotice text="Connecting…" />;
};
