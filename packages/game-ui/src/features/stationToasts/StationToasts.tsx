import crewStyles from 'common-ui/CrewColors.module.css';
import { crewRoleLabels } from 'common-ui/features/crew/utils/crewRoleLabels';
import { classNames } from 'common-ui/utils/classNames';
import { FC } from 'react';
import styles from './StationToasts.module.css';
import type { StationToast } from './StationWatcher';

type Props = {
    toasts: readonly StationToast[];
    paused: boolean;
};

/** Tells the bridge when a crew member's phone has lost its connection, as nobody else can see that, and when their station is crewed again. */
export const StationToasts: FC<Props> = ({ toasts, paused }) => {
    // However many are missing, pausing only needs suggesting once.
    const lastLost = toasts.filter(toast => toast.change === 'lost').at(-1);

    return (
        <div className={styles.toasts} role="status">
            {toasts.map((toast) => {
                const { role, change } = toast;
                return (
                    <div key={`${role} ${change}`} className={classNames(styles.toast, crewStyles[role])}>
                        <p className={styles.title}>{change === 'lost' ? `${crewRoleLabels[role].name} disconnected` : `${crewRoleLabels[role].name} is back`}</p>
                        {toast === lastLost && !paused && <p className={styles.text}>You may want to pause until they&apos;re back.</p>}
                    </div>
                );
            })}
        </div>
    );
};
