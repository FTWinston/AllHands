import { useRoomState } from '@colyseus/react';
import { CrewRole, crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { ScreenFade } from 'common-ui/components/ScreenFade';
import { sounds } from 'common-ui/features/sound/sounds';
import { useEffect, useRef, FC } from 'react';
import { enterFullscreen, exitFullscreen } from '../../utils/fullscreen';
import { GameLobbyDisplay } from './GameLobbyDisplay';
import type { ClientRoom } from 'common-ui/types/ClientRoom';

type Props = {
    room: ClientRoom;
    crewId: string;
    role: CrewRole | null;
};

export const GameLobby: FC<Props> = (props) => {
    const { room, crewId, role } = props;

    const occupiedRoles = useRoomState(room, (state) => {
        const crew = state.crews?.get(crewId);
        return crewRoleNames.filter(name => crew?.[`${name}ClientId`]);
    }) ?? [];

    useRoleCountSounds(occupiedRoles.length);

    const sceneChange = useRoomState(room, state => state.sceneChange);

    const continuedSector = useRoomState(room, state => state.continuedSector) ?? 0;

    return (
        <>
            <GameLobbyDisplay
                crewId={crewId}
                role={role}
                continuedSector={continuedSector}
                helmOccupied={occupiedRoles.includes('helm')}
                tacticalOccupied={occupiedRoles.includes('tactical')}
                scienceOccupied={occupiedRoles.includes('science')}
                engineerOccupied={occupiedRoles.includes('engineer')}
                onRoleChange={(newRole) => {
                    room.send('role', newRole);
                    if (newRole !== '') {
                        enterFullscreen();
                    } else {
                        exitFullscreen();
                    }
                }}
            />
            <ScreenFade covered={sceneChange === 'start'} />
        </>
    );
};

/** Blip up whenever someone takes a role, and down when someone gives one up. */
function useRoleCountSounds(occupiedCount: number) {
    const previousCount = useRef(occupiedCount);

    useEffect(() => {
        if (occupiedCount > previousCount.current) {
            sounds.roleClaimed();
        } else if (occupiedCount < previousCount.current) {
            sounds.roleReleased();
        }
        previousCount.current = occupiedCount;
    }, [occupiedCount]);
}
