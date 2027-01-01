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
    /** How many of the active blocks, counting back from the last, to fill solidly, with the rest hatched, e.g. the charge a weapon's next shot will use. Without it, they're all solid. */
    solidLast?: number;
    /** How many blocks at the end can't be filled, shown hatched in red, e.g. charge a weapon has used and can't take again. */
    unusableLast?: number;
    /** How many blocks after the active ones to pulse, as they'd be filled by what's about to be done, e.g. spending a card on a weapon's charge. */
    previewNext?: number;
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
            aria-valuetext={`${props.value} of ${props.maxValue}`}
            title={props.title}
        >
            {Array.from({ length: blockCount }, (_, index) => {
                const isActive = index < activeCount;
                const isLastActive = index === activeCount - 1;
                const isHatched = props.solidLast !== undefined && index < activeCount - props.solidLast;
                const isUnusable = props.unusableLast !== undefined && index >= blockCount - props.unusableLast;
                const isPreview = !isActive && index < activeCount + (props.previewNext ?? 0);

                return (
                    <div
                        key={index}
                        className={classNames(
                            styles.block,
                            isActive ? styles.blockActive : undefined,
                            props.outlineInactiveBlocks ? styles.blockOutline : undefined,
                            isHatched ? styles.blockHatched : undefined,
                            isUnusable ? styles.blockUnusable : undefined,
                            isPreview ? styles.blockPreview : undefined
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
