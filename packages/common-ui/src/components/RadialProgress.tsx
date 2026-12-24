import { Cooldown } from 'common-data/types/Cooldown';
import { FC } from 'react';
import { useCooldownFraction } from '../hooks/useCooldownFraction';
import { classNames } from '../utils/classNames';
import styles from './RadialProgress.module.css';

export type Props = {
    className?: string;
    progress?: Cooldown | null;
    visualAdjustment?: (fraction: number) => number;
    title: string;
    backgroundColor?: string;
};

export const RadialProgress: FC<Props> = (props) => {
    const generationProgress = useCooldownFraction(props.progress);

    const adjustedProgress = props.visualAdjustment?.(generationProgress) ?? generationProgress;

    return (
        <div
            className={classNames(styles.progress, props.className)}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(generationProgress * 100)}
            style={{ '--fraction': adjustedProgress, '--background-color': props.backgroundColor }}
            title={props.title}
        />
    );
};
