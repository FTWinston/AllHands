import { classNames } from 'common-ui/utils/classNames';
import { FC } from 'react';
import styles from './CoachingBanner.module.css';
import type { CoachingInfo } from 'common-data/features/space/types/CoachingInfo';

type Props = {
    coaching: CoachingInfo | null | undefined;
    /** Lays the hint over what's above the hand, rather than making room for it. */
    overlaid?: boolean;
};

/** A hint for this crew member, just above their hand. It's always there, even with nothing to say, so that a screen reader says each hint as it appears. */
export const CoachingBanner: FC<Props> = ({ coaching, overlaid }) => (
    <div role="status" className={classNames(styles.space, overlaid ? styles.overlaid : null)}>
        {coaching && <p key={coaching.text} className={styles.banner}>{coaching.text}</p>}
    </div>
);
