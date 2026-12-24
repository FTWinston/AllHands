import { FC } from 'react';
import { useGameMusic } from './useGameMusic';
import type { Room } from '@colyseus/sdk';
import type { GameState } from 'engine/state/GameState';

type Props = {
    /** Null while not connected to a game. */
    room: Room<unknown, GameState> | null;
    /** Whether the connection to a game was lost, and it's being rejoined. */
    isReconnecting: boolean;
    shipId: string | null;
};

/** Plays the game's music, showing nothing. It's kept apart from the screens so that the ship's every change doesn't re-render them. */
export const GameMusicPlayer: FC<Props> = (props) => {
    useGameMusic(props.room, props.shipId, props.isReconnecting);
    return null;
};
