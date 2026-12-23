import { easierDifficulty, type GameDifficulty } from 'common-data/types/GameDifficulty';
import { difficultyNames } from 'common-ui/utils/difficultyNames';
import { FC } from 'react';
import { DifficultySelect } from 'src/components/DifficultySelect';
import styles from './DifficultyMenu.module.css';
import { Menu } from './Menu';
import { MenuItem } from './MenuItem';

type Props = {
    difficulty: GameDifficulty;
    /** The easiest that the run has been played at so far. */
    runDifficulty: GameDifficulty;
    setDifficulty: (difficulty: GameDifficulty) => void;
    back: () => void;
};

/** Changes the difficulty partway through a run, saying beforehand what that has the run count as. */
export const DifficultyMenu: FC<Props> = ({ difficulty, runDifficulty, setDifficulty, back }) => {
    const willCountAs = easierDifficulty(difficulty, runDifficulty);
    const name = <strong className={styles.name}>{difficultyNames[willCountAs]}</strong>;

    return (
        <Menu heading="Game paused">
            <li className={styles.choice}>
                <DifficultySelect value={difficulty} onChange={setDifficulty} />
                <p className={styles.effect} role="status">
                    {willCountAs !== runDifficulty
                        ? (
                            <>
                                Once you resume, this run will count as
                                {' '}
                                {name}
                                , even if you change it back later.
                            </>
                        )
                        : (
                            <>
                                This run counts as
                                {' '}
                                {name}
                                {difficulty !== runDifficulty && ', the easiest it has been played at'}
                                .
                            </>
                        )}
                </p>
            </li>

            <MenuItem
                text="Go back"
                number={1}
                onClick={back}
            />
        </Menu>
    );
};
