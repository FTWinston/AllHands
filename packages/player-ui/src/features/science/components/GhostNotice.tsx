import { useTimeProvider } from 'common-ui/hooks/useTimeProvider';
import { FC, useState } from 'react';
import styles from './GhostNotice.module.css';

type Props = {
    /** The game time at which science last found a sensor ghost where it expected a ship, or 0 if it never has. */
    exposedTime: number;
};

/** How long after a ghost is found the notice can still be shown, in milliseconds of game time. It fades out by itself, in real time, so this has to be long enough for that at the fastest speed. */
const noticeDuration = 7000;

/** Tells science that what it played on a target was a sensor ghost, for a few seconds after it finds one. */
export const GhostNotice: FC<Props> = ({ exposedTime }) => {
    const timeProvider = useTimeProvider();
    const [fadedTime, setFadedTime] = useState(0);

    if (exposedTime === 0 || exposedTime === fadedTime || timeProvider.getServerTime() - exposedTime >= noticeDuration) {
        return null;
    }

    // Keyed by when it happened, so that finding another starts the fade over.
    return (
        <div key={exposedTime} className={styles.ghostNotice} role="alert" onAnimationEnd={() => setFadedTime(exposedTime)}>
            Sensor ghost: no ship there
        </div>
    );
};
