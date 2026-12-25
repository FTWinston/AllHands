import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { LinearProgress } from 'common-ui/components/LinearProgress';
import { sounds } from 'common-ui/features/sound/sounds';
import { classNames } from 'common-ui/utils/classNames';
import { FC, useEffect, useRef } from 'react';
import styles from './WeakPointWarning.module.css';
import type { SystemSummariesInfo } from 'common-data/features/space/types/GameObjectInfo';

type Props = {
    /** The ship's own systems, or undefined if there's no ship. */
    systems: SystemSummariesInfo | undefined;
};

/**
 * Says which of the ship's own systems have a weak point that a hostile deflector has made: while it forms, which is the crew's chance to do something about it, and while it can be hit.
 * It says which side it's on, as turning that away is up to the helm. The engineer can see it on the system's tile, and purge it.
 */
export const WeakPointWarning: FC<Props> = ({ systems }) => {
    const weakPoints = systems
        ? shipSystems.flatMap((system) => {
            const { side, weakPoint } = systems[system];
            return weakPoint ? [{ system, side, weakPoint }] : [];
        })
        : [];

    // Sounds as each one starts to form, not as it opens.
    const formingCount = weakPoints.filter(({ weakPoint }) => !weakPoint.isOpen).length;
    const previousCount = useRef(0);
    useEffect(() => {
        if (formingCount > previousCount.current) {
            sounds.weakPointForming();
        }
        previousCount.current = formingCount;
    }, [formingCount]);

    // This is there even while it's empty, as screen readers only announce what's added to a status that they already know of.
    return (
        <div className={styles.warnings} role="status">
            {weakPoints.map(({ system, side, weakPoint }) => (
                <div key={system} className={classNames(styles.warning, weakPoint.isOpen ? styles.open : null)}>
                    <span className={styles.title}>{weakPoint.isOpen ? 'Weak point open' : 'Weak point forming'}</span>
                    <span className={styles.place}>{side ? `${system}, ${side}` : system}</span>
                    <LinearProgress
                        className={styles.progress}
                        progress={weakPoint.progress}
                        direction="right"
                        title={weakPoint.isOpen ? 'Time until the weak point closes' : 'Time until the weak point opens'}
                    />
                </div>
            ))}
        </div>
    );
};
