import { useRoomState } from '@colyseus/react';
import { GameEndedDisplay } from 'common-ui/components/GameEndedDisplay';
import { Screen } from 'common-ui/components/Screen';
import { FC } from 'react';
import type { Room } from '@colyseus/sdk';
import type { GameOutcome } from 'common-data/features/sectors/types/GamePhase';
import type { GameState } from 'engine/state/GameState';

type Props = {
    room: Room<unknown, GameState>;
};

/**
 * What a crew member sees once the game is over. Their station needs a ship, which they might no longer have.
 * The sector's message and the difficulty are left to the viewscreen.
 */
export const CrewGameEnded: FC<Props> = ({ room }) => {
    const outcome = (useRoomState(room, state => state.outcome) ?? null) as GameOutcome | null;

    return (
        <Screen>
            <GameEndedDisplay outcome={outcome} />
        </Screen>
    );
};
