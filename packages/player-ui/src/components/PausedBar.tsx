import { Button } from 'common-ui/components/Button';
import { alwaysUsable } from 'src/hooks/useInertBehind';
import { useResume } from 'src/hooks/usePaused';
import styles from './PausedBar.module.css';

/** Shown at the foot of the screen while the game is paused, leaving everything else to be read. */
export const PausedBar = () => {
    const resume = useResume();

    return resume && (
        <div className={styles.bar} role="status" {...alwaysUsable}>
            <span className={styles.text}>Game paused</span>
            <Button palette="good" onClick={resume}>Resume</Button>
        </div>
    );
};
