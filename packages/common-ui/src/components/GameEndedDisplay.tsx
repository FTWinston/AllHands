import { FC, PropsWithChildren, useContext } from 'react';
import { DemoContext } from '../contexts/DemoContext';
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

/** The demo is won at the end of its only sector, so this says that there's more. Once there's somewhere to get the full game, how to get there belongs here too. */
const DemoVictory: FC = () => (
    <>
        <p className={styles.text}>The crew has made it through the first sector.</p>
        <p className={styles.demo}>This is the end of the demo. The journey continues in the full game.</p>
    </>
);

/** How the game ended, with anything to do about it as its children. */
export const GameEndedDisplay: FC<Props> = ({ outcome, message, runDifficulty, children }) => {
    const isDemo = useContext(DemoContext);
    const banner = outcome ? banners[outcome] : { title: 'Game over', text: 'The game has ended.' };

    return (
        <section className={`${styles.root} ${outcome ? styles[outcome] : ''}`} aria-label={banner.title}>
            <h1 className={styles.title}>{banner.title}</h1>
            {isDemo && outcome === 'victory'
                ? <DemoVictory />
                : <p className={styles.text}>{message?.kind === 'defeat' ? message.text : banner.text}</p>}
            {runDifficulty && <p className={styles.difficulty}>{`Difficulty: ${difficultyNames[runDifficulty]}`}</p>}
            {children && <div className={styles.actions}>{children}</div>}
        </section>
    );
};
