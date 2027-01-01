import { useRoomState } from '@colyseus/react';
import { ErrorCode, MatchMakeError } from '@colyseus/sdk';
import { roomIdentifier } from 'common-data/utils/constants';
import { TimeSynchronizer } from 'common-ui/classes/TimeSynchronizer';
import { keepConnected } from 'common-ui/utils/keepConnected';
import { useEffect, useRef, useState } from 'react';
import { getKnownCardTypes } from '../features/cardCompendium/utils/knownCardStorage';
import { getStartsWithTutorial } from '../features/lobby/utils/tutorialSetting';
import type { FailedJoin } from '../features/menus/types/FailedJoin';
import type { DevEncounterInfo } from 'common-data/features/sectors/types/DevEncounterInfo';
import type { ConnectionState } from 'common-data/types/ConnectionState';
import type { ServerAddress } from 'common-data/types/ServerAddress';
import type { ClientRoom } from 'common-ui/types/ClientRoom';
import type { GameState } from 'engine/state/GameState';

// A temporary stub that satisfies useRoomState's property access when room is null.
const emptyRoom = { state: null, serializer: { decoder: null } } as unknown as ClientRoom;

export function useRoomConnection(
    serverAddress: ServerAddress | undefined | null,
    setConnectionState: (state: ConnectionState) => void
) {
    const [room, setConnectedRoom] = useState<ClientRoom | null>(null);
    const timeSynchronizer = useRef<TimeSynchronizer | null>(null);
    const [crewId, setCrewId] = useState<string | null>(null);
    const [shipId, setShipId] = useState<string | null>(null);
    // Only ever populated by servers built with dev tools; the server sends the list once, right after joining.
    const [devEncounters, setDevEncounters] = useState<DevEncounterInfo[]>([]);
    // Set if the game at the current address couldn't be joined in the first place.
    const [failedJoin, setFailedJoin] = useState<FailedJoin | null>(null);

    const gameStatus = useRoomState(room ?? emptyRoom, state => state.gameStatus) ?? 'setup';

    useEffect(() => {
        if (!serverAddress) {
            return;
        }

        const wsUrl = `ws://${serverAddress.ip}:${serverAddress.port}`;
        console.log(`connecting to game server at ${wsUrl}...`);

        // Sent when rejoining, to get the same crew back.
        let joinedCrewId: string | undefined;

        // What the crew last chose, which the server only uses if it has a new lobby for them, such as when they try again after losing.
        let lastState: GameState | undefined;
        const getLastChoices = () => joinedCrewId && lastState?.crews
            ? {
                shipType: lastState.crews.get(joinedCrewId)?.shipType,
                difficulty: lastState.difficulty,
                newGame: lastState.gameStatus === 'ended' || !lastState.isContinued,
            }
            : {};

        const leave = keepConnected({
            url: wsUrl,
            // Cards known from earlier games count as seen by the crew from the start.
            join: (client, rejoinToken) => client.joinOrCreate<GameState>(roomIdentifier, {
                type: 'ship',
                crewId: joinedCrewId,
                rejoinToken,
                knownCardTypes: [...getKnownCardTypes()],
                startsWithTutorial: getStartsWithTutorial(),
                ...getLastChoices(),
            }),
            onRoom: (joinedRoom) => {
                setConnectedRoom(joinedRoom);
                console.log('connected to game server', joinedRoom);

                timeSynchronizer.current = new TimeSynchronizer(joinedRoom);

                timeSynchronizer.current.start();

                joinedRoom.onMessage('joined', (message) => {
                    console.log(`joined as ship for crew ${message.crewId}`);
                    joinedCrewId = message.crewId;
                    setCrewId(message.crewId);
                    setConnectionState('connected');
                    lastState = joinedRoom.state;
                });

                joinedRoom.onMessage('ship', (message) => {
                    console.log(`ship assigned: ${message.shipId}`);
                    setShipId(message.shipId);
                });

                if (import.meta.env.DEV_TOOLS) {
                    joinedRoom.onMessage('devEncounterList', (encounters) => {
                        setDevEncounters(encounters);
                    });
                }
            },
            onLost: (hadJoined, error) => {
                timeSynchronizer.current?.stop();
                setConnectedRoom(null);
                setShipId(null);

                if (hadJoined) {
                    setConnectionState('reconnecting');
                } else {
                    // There may be no game there, so go back to the menu, which says so.
                    leave();
                    setFailedJoin({ address: serverAddress, wasRefused: error instanceof MatchMakeError && error.code === ErrorCode.APPLICATION_ERROR });
                    setConnectionState('disconnected');
                }
            },
        });

        return () => {
            timeSynchronizer.current?.stop();
            leave();

            // This game has nothing to do with whichever game is joined next.
            setShipId(null);
            setFailedJoin(null);
        };
    }, [serverAddress, setConnectionState]);

    return [room, crewId, shipId, gameStatus, timeSynchronizer.current, devEncounters, failedJoin] as const;
}
