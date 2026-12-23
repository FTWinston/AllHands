import { difficultySpeeds, gameDifficulties, type GameDifficulty } from 'common-data/types/GameDifficulty';
import { Select } from 'common-ui/components/Select';
import { difficultyNames } from 'common-ui/utils/difficultyNames';
import { FC } from 'react';

type Props = {
    value: GameDifficulty;
    onChange: (value: GameDifficulty) => void;
};

const options = gameDifficulties.map(difficulty => ({
    value: difficulty,
    label: difficultyNames[difficulty],
    detail: `${Math.round(difficultySpeeds[difficulty] * 100)}% speed`,
}));

/** Chooses how hard the game is, which is only a matter of how fast it runs, so each choice says so. */
export const DifficultySelect: FC<Props> = ({ value, onChange }) => (
    <Select
        label="Difficulty"
        hint="This only sets the game's speed. Slower gives you longer to talk and decide."
        options={options}
        value={value}
        onChange={onChange}
    />
);
