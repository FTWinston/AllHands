import { Slider as BaseSlider } from '@base-ui/react/slider';
import { FC, ReactNode } from 'react';
import colorPalettes from '../ColorPalette.module.css';
import { ColorPalette } from '../types/ColorPalette';
import { classNames } from '../utils/classNames';
import styles from './Slider.module.css';

type Props = {
    label: ReactNode;
    /** Shown beside the label: the value, unless given something else. */
    valueText?: ReactNode;
    value: number;
    min: number;
    max: number;
    step?: number;
    onValueChange: (value: number) => void;
    disabled?: boolean;
    palette?: ColorPalette;
    className?: string;
};

/** A labelled slider, for picking a number from a range. */
export const Slider: FC<Props> = ({ label, valueText, value, min, max, step = 1, onValueChange, disabled, palette, className }) => (
    <BaseSlider.Root
        className={classNames(styles.slider, palette ? colorPalettes[palette] : null, className)}
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={value => onValueChange(value)}
    >
        <div className={styles.header}>
            <BaseSlider.Label className={styles.label}>{label}</BaseSlider.Label>
            <span className={styles.value}>{valueText ?? value}</span>
        </div>
        <BaseSlider.Control className={styles.control}>
            <BaseSlider.Track className={styles.track}>
                <BaseSlider.Indicator className={styles.indicator} />
                <BaseSlider.Thumb className={styles.thumb} />
            </BaseSlider.Track>
        </BaseSlider.Control>
    </BaseSlider.Root>
);
