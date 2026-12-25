import { Button } from 'common-ui/components/Button';
import { focusHand } from 'src/features/cardui/utils/focusHand';
import { alwaysUsable } from 'src/hooks/useInertBehind';
import { useResume } from 'src/hooks/usePaused';
import styles from './PausedBar.module.css';

/** Shown at the foot of the screen while the game is paused, leaving everything else to be read. */
export const PausedBar = () => {
    const resume = useResume();

    return resume && (
        <div className={styles.bar} {...alwaysUsable}>
            <span className={styles.text} role="alert">Game paused</span>
            <Button
                palette="good"
                onClick={() => {
                    resume();
                    // This button is about to go, so the keyboard carries on from the hand.
                    focusHand();
                }}
            >
                Resume
            </Button>
        </div>
    );
};
