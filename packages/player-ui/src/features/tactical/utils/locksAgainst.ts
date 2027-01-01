import { maxLockLevel } from './lockPips';
import type { ScrollAlert } from 'common-ui/components/HorizontalScroll';

/** How many levels of Lock each other ship holds against ours, by its id. */
export type LocksAgainst = Partial<Record<string, number>>;

type LockAlerts = { previousAlert?: ScrollAlert; nextAlert?: ScrollAlert };

/** The nearest target on either side of the one shown that has Lock on our ship, if any does. The one shown says so itself. */
export function getLockAlerts(targets: readonly { id: string }[], shownIndex: number, locksAgainst: LocksAgainst): LockAlerts {
    const alerts: LockAlerts = {};

    targets.forEach(({ id }, index) => {
        if (!locksAgainst[id]) {
            return;
        }

        if (index < shownIndex) {
            // The last of these is the nearest.
            alerts.previousAlert = { index, label: 'Previous target with Lock on you' };
        } else if (index > shownIndex) {
            alerts.nextAlert ??= { index, label: 'Next target with Lock on you' };
        }
    });

    return alerts;
}

/** Which targets have Lock on our ship, and how much, for screen readers, such as "Alpha Raider has Lock on you, 2 of 5." Empty if none do. */
export function describeLocksAgainst(targets: readonly { id: string; name: string }[], locksAgainst: LocksAgainst, contactLabels: Partial<Record<string, string>> = {}): string {
    return targets
        .filter(({ id }) => locksAgainst[id])
        .map(({ id, name }) => `${contactLabels[id] ?? ''} ${name} has Lock on you, ${locksAgainst[id]} of ${maxLockLevel}.`.trim())
        .join(' ');
}

export type LockAlarm = { type: 'locked' } | { type: 'raised'; level: number };

/**
 * What to warn tactical of as the Lock held against the ship changes: another ship locking onto it, or else one that had already gaining more, and how much it now has.
 * Null if nothing got worse. Only one thing is warned of at a time: a new lock comes first, then the highest.
 */
export function getLockAlarm(previous: LocksAgainst, current: LocksAgainst): LockAlarm | null {
    let raisedTo = 0;

    for (const [shipId, level = 0] of Object.entries(current)) {
        const previousLevel = previous[shipId] ?? 0;
        if (level > 0 && previousLevel === 0) {
            return { type: 'locked' };
        }
        if (level > previousLevel) {
            raisedTo = Math.max(raisedTo, level);
        }
    }

    return raisedTo > 0 ? { type: 'raised', level: raisedTo } : null;
}
