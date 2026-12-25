import { Select as BaseSelect } from '@base-ui/react/select';
import { useId, useRef } from 'react';
import { default as ChevronIcon } from '../icons/chevron-forward.svg?react';
import { classNames } from '../utils/classNames';
import styles from './Select.module.css';

export type SelectOption<T extends string> = {
    value: T;
    label: string;
    /** What choosing this means, in a few words. */
    detail?: string;
};

type Props<T extends string> = {
    label: string;
    /** What this chooses, shown beneath it. */
    hint?: string;
    options: readonly SelectOption<T>[];
    value: T;
    onChange: (value: T) => void;
    className?: string;
};

/** Shows which of several options is chosen, and opens a list of them all to choose another. Everything scales with the font size around it. */
export const Select = <T extends string>({ label, hint, options, value, onChange, className }: Props<T>) => {
    const root = useRef<HTMLDivElement>(null);
    const hintId = useId();
    const chosen = options.find(option => option.value === value);

    return (
        <div ref={root} className={classNames(styles.root, className)}>
            <BaseSelect.Root
                items={options}
                value={value}
                onValueChange={(chosenValue) => {
                    if (chosenValue !== null) {
                        onChange(chosenValue);
                    }
                }}
            >
                <BaseSelect.Label className={styles.label}>{label}</BaseSelect.Label>
                <BaseSelect.Trigger className={styles.trigger} aria-describedby={hint ? hintId : undefined}>
                    <BaseSelect.Value className={styles.name} />
                    {chosen?.detail && <span className={styles.detail}>{chosen.detail}</span>}
                    <BaseSelect.Icon className={styles.icon}><ChevronIcon /></BaseSelect.Icon>
                </BaseSelect.Trigger>

                {/* Kept in here, rather than put in the body, so that it's the same size as what's around it. */}
                <BaseSelect.Portal container={root}>
                    <BaseSelect.Positioner className={styles.positioner} positionMethod="fixed" alignItemWithTrigger={false} sideOffset={6}>
                        <BaseSelect.Popup className={styles.popup}>
                            <BaseSelect.List className={styles.list}>
                                {options.map(option => (
                                    <BaseSelect.Item key={option.value} value={option.value} className={styles.option}>
                                        <span className={styles.tick}>
                                            <BaseSelect.ItemIndicator>✓</BaseSelect.ItemIndicator>
                                        </span>
                                        <BaseSelect.ItemText className={styles.name}>{option.label}</BaseSelect.ItemText>
                                        {option.detail && <span className={styles.detail}>{option.detail}</span>}
                                    </BaseSelect.Item>
                                ))}
                            </BaseSelect.List>
                        </BaseSelect.Popup>
                    </BaseSelect.Positioner>
                </BaseSelect.Portal>
            </BaseSelect.Root>

            {hint && <p id={hintId} className={styles.hint}>{hint}</p>}
        </div>
    );
};
