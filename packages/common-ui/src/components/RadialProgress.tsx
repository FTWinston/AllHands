import { Cooldown } from 'common-data/types/Cooldown';
import { FC } from 'react';
import { useCooldownElement } from '../hooks/useCooldownElement';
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
    // Around a pixel, on the biggest of these.
    const ref = useCooldownElement(props.progress, { adjust: props.visualAdjustment, step: 0.005 });

    return (
        <div
            ref={ref}
            className={classNames(styles.progress, props.className)}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            // @ts-expect-error CSS custom property
            style={{ '--background-color': props.backgroundColor }}
            title={props.title}
        />
    );
};
