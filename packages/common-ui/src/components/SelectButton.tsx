import { FC, useId } from 'react';
import { default as ChevronIcon } from '../icons/chevron-forward.svg?react';
import { classNames } from '../utils/classNames';
import styles from './Select.module.css';

type Props = {
    label: string;
    /** What this chooses, shown beneath it. */
    hint?: string;
    /** The name of what's chosen. */
    chosen: string;
    /** What that means, in a few words. */
    detail?: string;
    /** Opens a dialog to choose another in. */
    onClick: () => void;
};

/** Looks like a Select, for a choice that needs more room to explain than a list has. */
export const SelectButton: FC<Props> = ({ label, hint, chosen, detail, onClick }) => {
    const id = useId();

    return (
        <div className={styles.root}>
            <div id={`${id}-label`} className={styles.label}>{label}</div>
            <button
                type="button"
                className={styles.trigger}
                onClick={onClick}
                aria-haspopup="dialog"
                aria-labelledby={`${id}-label ${id}-chosen`}
                aria-describedby={hint ? `${id}-hint` : undefined}
            >
                <span id={`${id}-chosen`} className={styles.name}>{chosen}</span>
                {detail && <span className={styles.detail}>{detail}</span>}
                <span className={classNames(styles.icon, styles.opensDialog)} aria-hidden="true"><ChevronIcon /></span>
            </button>
            {hint && <p id={`${id}-hint`} className={styles.hint}>{hint}</p>}
        </div>
    );
};
