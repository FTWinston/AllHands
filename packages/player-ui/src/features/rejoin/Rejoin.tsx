import { useRoomState } from '@colyseus/react';
import { crewRoleNames, getRole } from 'common-data/features/ships/types/CrewRole';
import { FC } from 'react';
import { enterFullscreen } from '../../utils/fullscreen';
import { RejoinDisplay } from './RejoinDisplay';
import type { ClientRoom } from 'common-ui/types/ClientRoom';

type Props = {
    room: ClientRoom;
    crewId: string;
};

/** Shown to someone who has no station in a game that's underway, to take over an empty one. */
export const Rejoin: FC<Props> = ({ room, crewId }) => {
    const emptyStations = useRoomState(room, (state) => {
        const crew = state.crews?.get(crewId);
        return crewRoleNames.filter(name => crew?.[`${name}ClientId`] === '');
    }) ?? [];

    return (
        <RejoinDisplay
            emptyStations={emptyStations}
            claim={(station) => {
                room.send('role', getRole(station));
                enterFullscreen();
            }}
        />
    );
};
