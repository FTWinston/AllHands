import { FC, PropsWithChildren } from 'react';
import { difficultyNames } from '../utils/difficultyNames';
import styles from './GameEndedDisplay.module.css';
import type { GameOutcome } from 'common-data/features/sectors/types/GamePhase';
import type { SectorMessageInfo } from 'common-data/features/sectors/types/SectorMessageInfo';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';

type Props = PropsWithChildren<{
    outcome: GameOutcome | null;
    /** The defeat message of the sector the crew was lost in, if any. */
    message?: SectorMessageInfo | null;
    /** What the run counts as (see `GameState`). */
    runDifficulty?: GameDifficulty;
}>;

const banners: Record<GameOutcome, { title: string; text: string }> = {
    victory: { title: 'Victory', text: 'The crew has made it through every sector.' },
    defeat: { title: 'Defeat', text: 'The ship has been lost.' },
};

/** How the game ended, with anything to do about it as its children. */
export const GameEndedDisplay: FC<Props> = ({ outcome, message, runDifficulty, children }) => {
    const banner = outcome ? banners[outcome] : { title: 'Game over', text: 'The game has ended.' };

    return (
        <section className={`${styles.root} ${outcome ? styles[outcome] : ''}`} aria-label={banner.title}>
            <h1 className={styles.title}>{banner.title}</h1>
            <p className={styles.text}>{message?.kind === 'defeat' ? message.text : banner.text}</p>
            {runDifficulty && <p className={styles.difficulty}>{`Difficulty: ${difficultyNames[runDifficulty]}`}</p>}
            {children && <div className={styles.actions}>{children}</div>}
        </section>
    );
};
