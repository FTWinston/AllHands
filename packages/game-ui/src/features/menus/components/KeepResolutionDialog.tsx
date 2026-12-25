import { Button } from 'common-ui/components/Button';
import { Dialog } from 'common-ui/components/Dialog';
import { FC, useEffect, useState } from 'react';
import { formatResolution } from '../utils/formatResolution';
import styles from './KeepResolutionDialog.module.css';
import type { Resolution } from 'common-data/types/ResolutionState';

type Props = {
    /** When it goes back by itself, which the app sees to, as what's shown here might not be visible. */
    endsAt: number;
    /** What it goes back to. */
    previous: Resolution;
    keep: () => void;
    undo: () => void;
};

const getSecondsLeft = (endsAt: number) => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));

/** Asks whether to keep a resolution that's being tried. */
export const KeepResolutionDialog: FC<Props> = ({ endsAt, previous, keep, undo }) => {
    const [secondsLeft, setSecondsLeft] = useState(() => getSecondsLeft(endsAt));

    useEffect(() => {
        const interval = setInterval(() => setSecondsLeft(getSecondsLeft(endsAt)), 200);
        return () => clearInterval(interval);
    }, [endsAt]);

    return (
        <Dialog
            isOpen
            // Closing it any other way than by choosing to keep it is taken as not wanting it.
            setOpen={undo}
            title="Keep this resolution?"
            prompt={`It will go back to ${formatResolution(previous)} in ${secondsLeft} ${secondsLeft === 1 ? 'second' : 'seconds'}.`}
        >
            <div className={styles.actions}>
                <Button outlined onClick={undo}>Go back</Button>
                <Button onClick={keep}>Keep it</Button>
            </div>
        </Dialog>
    );
};
