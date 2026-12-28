import { difficultyNames } from 'common-ui/utils/difficultyNames';
import { FC } from 'react';
import { Menu } from './Menu';
import { MenuItem } from './MenuItem';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';

type Props = {
    resumeGame: () => void;
    difficulty: GameDifficulty;
    showDifficulty: () => void;
    showSettings: () => void;
    /** Whether the game is saved as it goes, so can be quit without losing it. */
    isSaved: boolean;
    disconnect: () => void;
};

export const InGameMenu: FC<Props> = props => (
    <Menu heading="Game paused">
        <MenuItem
            text="Resume game"
            number={1}
            emphasis="primary"
            onClick={props.resumeGame}
        />

        <MenuItem
            text={`Difficulty: ${difficultyNames[props.difficulty]}`}
            number={2}
            onClick={props.showDifficulty}
        />

        <MenuItem
            text="Settings"
            number={3}
            onClick={props.showSettings}
        />

        <MenuItem
            text="Quit to main menu"
            number={4}
            emphasis="danger"
            onClick={props.disconnect}
            confirmPrompt={`Are you sure you want to quit to the main menu?${props.isSaved ? ' Your progress will be saved.' : ''}`}
        />
    </Menu>
);
