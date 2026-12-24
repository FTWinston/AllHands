import { useRoomState } from '@colyseus/react';
import { getStateCallbacks } from '@colyseus/sdk';
import { crewRoleNames, getRole, type CrewRole } from 'common-data/features/ships/types/CrewRole';
import { getJoinRefusal, type JoinRefusal } from 'common-data/types/JoinRefusal';
import { roomIdentifier, soloCrewIdentifier } from 'common-data/utils/constants';
import { TimeSynchronizer } from 'common-ui/classes/TimeSynchronizer';
import { keepConnected } from 'common-ui/utils/keepConnected';
import { useEffect, useRef, useState } from 'react';
import type { ConnectionState } from 'common-data/types/ConnectionState';
import type { ClientRoom } from 'common-ui/types/ClientRoom';
import type { GameState } from 'engine/state/GameState';

// A temporary stub that satisfies useRoomState's property access when room is null.
const emptyRoom = { state: null, serializer: { decoder: null } } as unknown as ClientRoom;

export function useRoomConnection(
    setConnectionState: (state: ConnectionState) => void
) {
    const [connectedRoom, setConnectedRoom] = useState<ClientRoom | null>(null);
    const timeSynchronizer = useRef<TimeSynchronizer | null>(null);
    const [crewId] = useState<string>(() => new URLSearchParams(window.location.search).get('crew') ?? soloCrewIdentifier);
    const [role, setRole] = useState<CrewRole | null>(null);
    // Whether the server has dev tools on, which it says when we join. There's no build-time flag for this, as the server decides.
    const [devTools, setDevTools] = useState(false);
    // Why the server won't have us, if it last turned us away.
    const [refusal, setRefusal] = useState<JoinRefusal | null>(null);

    const gameStatus = useRoomState(connectedRoom ?? emptyRoom, state => state.gameStatus) ?? 'setup';

    // Derive shipId from schema state so it's always in sync with gameStatus (same state patch).
    // crew.shipId is set permanently when the scenario starts; we return null when not active.
    // A paused game keeps its ship in view, which dev tools rely on to show the game while paused.
    const shipId = useRoomState(connectedRoom ?? emptyRoom, (state) => {
        if (state?.gameStatus !== 'active' && state?.gameStatus !== 'paused') return null;
        return state.crews?.get(crewId)?.shipId ?? null;
    }) ?? null;

    useEffect(() => {
        const wsUrl = `ws://${window.location.hostname}:${window.location.port}`;
        console.log(`connecting to game server at ${wsUrl}..., using crew ID ${crewId}`);

        const leave = keepConnected({
            url: wsUrl,
            // Only the viewscreen can create the game.
            join: (client, rejoinToken) => client.join<GameState>(roomIdentifier, { type: 'crew', crewId, rejoinToken }),
            onRoom: (joinedRoom) => {
                setConnectedRoom(joinedRoom);
                console.log('connected to game server', joinedRoom);

                timeSynchronizer.current = new TimeSynchronizer(joinedRoom);

                timeSynchronizer.current.start();

                joinedRoom.onMessage<{ crewId: string; devTools?: boolean }>('joined', (message) => {
                    console.log(`joined crew ${message.crewId}`);
                    setDevTools(message.devTools === true);

                    const crew = joinedRoom.state.crews.get(crewId);
                    if (!crew) {
                        console.error(`crew ${crewId} not found in room state`);
                        // Closing the connection has us try again.
                        joinedRoom.connection.close();
                        return;
                    }

                    // Update role based on server state.
                    const updateRole = () => {
                        const roleName = crewRoleNames.find(name => crew[`${name}ClientId`] === joinedRoom.sessionId);
                        setRole(roleName ? getRole(roleName) : null);
                    };
                    updateRole();

                    // Do this again when roles change.
                    const callbacks = getStateCallbacks(joinedRoom);
                    callbacks(crew).onChange(updateRole);

                    setRefusal(null);
                    setConnectionState('connected');
                });

                joinedRoom.onMessage<{ shipId: string | null }>('ship', (message) => {
                    console.log(`ship assigned: ${message.shipId}`);
                });
            },
            onLost: (hadJoined, error) => {
                setRefusal(getJoinRefusal(error));
                timeSynchronizer.current?.stop();
                setConnectedRoom(null);
                setRole(null);
                setConnectionState(hadJoined ? 'reconnecting' : 'connecting');
            },
        });

        return () => {
            timeSynchronizer.current?.stop();
            leave();
        };
    }, [setConnectionState, crewId]);

    return [connectedRoom, crewId, shipId, role, gameStatus, timeSynchronizer.current, devTools, refusal] as const;
}
