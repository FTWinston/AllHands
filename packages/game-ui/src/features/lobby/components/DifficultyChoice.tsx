import { difficultySpeeds, gameDifficulties, type GameDifficulty } from 'common-data/types/GameDifficulty';
import { FC, useId } from 'react';
import styles from './DifficultyChoice.module.css';

const labels: Record<GameDifficulty, string> = {
    easiest: 'Easiest',
    veryEasy: 'Very easy',
    easy: 'Easy',
    fairlyEasy: 'Fairly easy',
    normal: 'Normal',
    hard: 'Hard',
    veryHard: 'Very hard',
};

type Props = {
    value: GameDifficulty;
    onChange: (value: GameDifficulty) => void;
};

/** Chooses how hard the game is, which is only a matter of how fast it runs, so each choice says so. */
export const DifficultyChoice: FC<Props> = ({ value, onChange }) => {
    const name = useId();
    const hintId = useId();

    return (
        <fieldset className={styles.root} aria-describedby={hintId}>
            <legend className={styles.legend}>Difficulty</legend>
            <p id={hintId} className={styles.hint}>
                This only sets the game's speed. Slower gives you longer to talk and decide.
            </p>
            <div className={styles.options}>
                {gameDifficulties.map(difficulty => (
                    <label key={difficulty} className={styles.option}>
                        <input
                            className={styles.input}
                            type="radio"
                            name={name}
                            value={difficulty}
                            checked={difficulty === value}
                            onChange={() => onChange(difficulty)}
                        />
                        <span className={styles.name}>{labels[difficulty]}</span>
                        <span className={styles.speed}>{`${Math.round(difficultySpeeds[difficulty] * 100)}% speed`}</span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
};
