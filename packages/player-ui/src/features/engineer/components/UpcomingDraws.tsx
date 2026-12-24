import { SystemIcon } from 'common-ui/icons/systems';
import { classNames } from 'common-ui/utils/classNames';
import { useRef } from 'react';
import { duration, easing, useQueueAnimation } from '../hooks/useQueueAnimation';
import styles from './UpcomingDraws.module.css';
import type { UpcomingDraw } from '../utils/getUpcomingDraws';

function describeDraw({ systems, isDamaged, isRerouted }: UpcomingDraw) {
    const names = systems.join(' and ');

    if (isDamaged) {
        return `none, as a card for ${names} is damaged`;
    }

    return isRerouted ? `${names} (rerouted)` : names;
}

export const describeUpcomingDraws = (draws: UpcomingDraw[]) => `Next to draw: ${draws.map(describeDraw).join('; ')}`;

type Props = {
    draws: UpcomingDraw[];
    className?: string;
};

/**
 * Which systems the reactor's next few cards make draw, soonest first, with a box for each card. Decorative: describe it with `describeUpcomingDraws`.
 * They move up as each is drawn, like the queue that they are.
 */
export const UpcomingDraws = ({ draws, className }: Props) => {
    const rowRef = useRef<HTMLSpanElement>(null);
    useQueueAnimation(rowRef, draws.map(draw => draw.cardId));

    return (
        <span
            ref={rowRef}
            className={classNames(styles.draws, className)}
            // @ts-expect-error CSS custom property
            style={{ '--transition': `${duration}ms ${easing}` }}
            aria-hidden="true"
        >
            {draws.map((draw, index) => (
                <span
                    key={draw.cardId}
                    className={classNames(
                        styles.draw,
                        index === 0 ? styles.next : undefined,
                        draw.isDamaged ? styles.damaged : undefined,
                        draw.isRerouted ? styles.rerouted : undefined
                    )}
                >
                    {draw.systems.map(system => <SystemIcon key={system} className={styles.icon} system={system} />)}
                </span>
            ))}
        </span>
    );
};
