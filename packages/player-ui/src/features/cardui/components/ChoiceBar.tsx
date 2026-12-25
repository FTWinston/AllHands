import { Button } from 'common-ui/components/Button';
import { FC, PropsWithChildren, useEffect, useId, useRef } from 'react';
import styles from './ChoiceBar.module.css';

type Props = PropsWithChildren<{
    /** What's being moved or played. */
    name?: string;
    prompt: string;
    onCancel: () => void;
}>;

/** Shown over the foot of the screen once a card has been picked up without dragging it, to say what to choose next, and let it be put back. Any children are buttons, beside Cancel. */
export const ChoiceBar: FC<Props> = ({ name, prompt, onCancel, children }) => {
    const promptId = useId();
    const ref = useRef<HTMLDivElement>(null);

    // Has a screen reader say what to do next, and a keyboard carry on from here.
    useEffect(() => ref.current?.focus({ preventScroll: true }), [name, prompt]);

    return (
        <div ref={ref} className={styles.bar} role="group" aria-labelledby={promptId} tabIndex={-1}>
            <div id={promptId} className={styles.text}>
                {name && <span className={styles.name}>{name}</span>}
                {' '}
                <span>{prompt}</span>
            </div>

            {children}
            <Button palette="grey" onClick={onCancel}>Cancel</Button>
        </div>
    );
};
