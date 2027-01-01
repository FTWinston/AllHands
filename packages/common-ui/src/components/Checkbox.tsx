import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { FC, useId } from 'react';
import { classNames } from '../utils/classNames';
import styles from './Checkbox.module.css';
import selectStyles from './Select.module.css';

type Props = {
    label: string;
    /** The name of what's on when this is checked, shown beside the box. */
    name: string;
    /** What checking this does, shown beneath it. */
    hint?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    className?: string;
};

/** Turns one thing on or off. It looks like a Select, so that they can go side by side. Everything scales with the font size around it. */
export const Checkbox: FC<Props> = ({ label, name, hint, checked, onChange, className }) => {
    const id = useId();

    return (
        <div className={classNames(selectStyles.root, className)}>
            <div id={`${id}-label`} className={selectStyles.label}>{label}</div>
            {/* A label, so that clicking anywhere on it counts. */}
            <label className={classNames(selectStyles.trigger, styles.panel)}>
                <BaseCheckbox.Root
                    className={styles.box}
                    checked={checked}
                    onCheckedChange={newValue => onChange(newValue)}
                    aria-labelledby={`${id}-label ${id}-name`}
                    aria-describedby={hint ? `${id}-hint` : undefined}
                >
                    <BaseCheckbox.Indicator className={styles.tick}>✓</BaseCheckbox.Indicator>
                </BaseCheckbox.Root>
                <span id={`${id}-name`} className={selectStyles.name}>{name}</span>
            </label>
            {hint && <p id={`${id}-hint`} className={selectStyles.hint}>{hint}</p>}
        </div>
    );
};
