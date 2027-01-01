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
    /** For a ring around a box rather than a circle, the size of its cut top right and bottom left corners, so that the ring fills at a constant speed around that outline. */
    cutCorners?: string;
};

export const RadialProgress: FC<Props> = (props) => {
    // Around a pixel, on the biggest of these.
    const ref = useCooldownElement(props.progress, { adjust: props.visualAdjustment, step: 0.005 });

    return (
        <div
            ref={ref}
            className={classNames(styles.progress, props.cutCorners ? styles.box : undefined, props.className)}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            style={{ '--background-color': props.backgroundColor, '--cut-corners': props.cutCorners }}
            title={props.title}
        />
    );
};
