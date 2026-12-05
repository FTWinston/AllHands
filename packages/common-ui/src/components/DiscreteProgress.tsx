import { Cooldown } from 'common-data/types/Cooldown';
import { FC } from 'react';
import { classNames } from '../utils/classNames';
import styles from './DiscreteProgress.module.css';
import { LinearProgress } from './LinearProgress';

export type Props = {
    className?: string;
    vertical?: boolean;
    outlineInactiveBlocks?: boolean;
    value: number;
    maxValue: number;
    title: string;
    decay?: Cooldown | null;
    /** Set off every this many blocks from the next ones with a wider gap, e.g. to show how much each of a weapon's shots uses. */
    groupSize?: number;
};

export const DiscreteProgress: FC<Props> = (props) => {
    const blockCount = Math.max(0, Math.floor(props.maxValue));
    const activeCount = Math.min(Math.max(0, Math.floor(props.value)), blockCount);

    return (
        <div
            className={classNames(styles.progress, props.vertical ? styles.vertical : undefined, props.className)}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={props.maxValue}
            aria-valuenow={props.value}
            title={props.title}
        >
            {Array.from({ length: blockCount }, (_, index) => {
                const isActive = index < activeCount;
                const isLastActive = index === activeCount - 1;
                const endsGroup = !!props.groupSize && props.groupSize > 1 && (index + 1) % props.groupSize === 0 && index < blockCount - 1;

                return (
                    <div
                        key={index}
                        className={classNames(
                            styles.block,
                            isActive ? styles.blockActive : undefined,
                            props.outlineInactiveBlocks ? styles.blockOutline : undefined,
                            endsGroup ? styles.groupEnd : undefined
                        )}
                    >
                        {isLastActive && (
                            <LinearProgress
                                progress={props.decay}
                                className={styles.decayProgress}
                                title="Losing charge"
                                direction={props.vertical ? 'down' : 'right'}
                            />
                        )}
                    </div>
                );
            })}
        </div>
    );
};
