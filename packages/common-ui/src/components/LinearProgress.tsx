import { Cooldown } from 'common-data/types/Cooldown';
import { FC } from 'react';
import { useCooldownElement } from '../hooks/useCooldownElement';
import { classNames } from '../utils/classNames';
import styles from './LinearProgress.module.css';

export type Props = {
    className?: string;
    progress?: Cooldown | null;
    direction: 'up' | 'down' | 'left' | 'right';
    title: string;
};

export const LinearProgress: FC<Props> = (props) => {
    // Around a pixel, on the widest of these.
    const ref = useCooldownElement(props.progress, { step: 0.001 });

    return (
        <div
            ref={ref}
            className={classNames(styles.progress, styles[props.direction], props.className)}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            title={props.title}
        />
    );
};
