import { useRoomState } from '@colyseus/react';
import { GameEndedDisplay } from 'common-ui/components/GameEndedDisplay';
import { Screen } from 'common-ui/components/Screen';
import { FC } from 'react';
import type { GameOutcome } from 'common-data/features/sectors/types/GamePhase';
import type { ClientRoom } from 'common-ui/types/ClientRoom';

type Props = {
    room: ClientRoom;
    /** Whether this is a single-crew game, whose viewscreen can start another. */
    canPlayAgain: boolean;
};

/**
 * What a crew member sees once the game is over. Their station needs a ship, which they might no longer have.
 * The sector's message and the difficulty are left to the viewscreen.
 */
export const CrewGameEnded: FC<Props> = ({ room, canPlayAgain }) => {
    const outcome = (useRoomState(room, state => state.outcome) ?? null) as GameOutcome | null;

    return (
        <Screen>
            <GameEndedDisplay outcome={outcome}>
                {canPlayAgain && <p>To play again, choose New game on the viewscreen.</p>}
            </GameEndedDisplay>
        </Screen>
    );
};
