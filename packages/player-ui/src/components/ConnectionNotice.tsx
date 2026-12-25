import { Screen } from 'common-ui/components/Screen';
import { FC } from 'react';
import styles from './ConnectionNotice.module.css';

type Props = {
    text: string;
};

/** Shown while there's no game to show, as this phone isn't connected to it. If that goes on for a while, it says what to check. */
export const ConnectionNotice: FC<Props> = ({ text }) => (
    <Screen centered padded>
        <div role="alert" className={styles.message}>
            <h1 className={styles.title}>{text}</h1>
            <p className={styles.advice}>Still trying. Check that the game is still open on the viewscreen, and that this phone is on the same Wi-Fi.</p>
        </div>
    </Screen>
);
