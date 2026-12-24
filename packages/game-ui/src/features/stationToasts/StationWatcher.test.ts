import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lostDelay, StationWatcher, toastDurations, type StationToast } from './StationWatcher';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

const without = (...roles: CrewRoleName[]) => crewRoleNames.filter(role => !roles.includes(role));

function watch(...initial: Parameters<StationWatcher['update']>) {
    let toasts: readonly StationToast[] = [];
    const onChange = vi.fn((changed: readonly StationToast[]) => {
        toasts = changed;
    });
    const watcher = new StationWatcher(onChange);
    watcher.update(...initial);
    return { watcher, onChange, getToasts: () => toasts };
}

describe('StationWatcher', () => {
    it('says when a station is lost and when it\'s back, each for a while', () => {
        const { watcher, getToasts } = watch(crewRoleNames);

        watcher.update(without('helm'));
        vi.advanceTimersByTime(lostDelay);
        expect(getToasts()).toEqual([{ role: 'helm', change: 'lost' }]);

        vi.advanceTimersByTime(toastDurations.lost);
        expect(getToasts()).toEqual([]);

        watcher.update(crewRoleNames);
        expect(getToasts()).toEqual([{ role: 'helm', change: 'back' }]);

        vi.advanceTimersByTime(toastDurations.back);
        expect(getToasts()).toEqual([]);
    });

    it('says nothing about a station that\'s back straight away', () => {
        const { watcher, onChange } = watch(crewRoleNames);

        watcher.update(without('helm'));
        vi.advanceTimersByTime(lostDelay - 1);
        watcher.update(crewRoleNames);
        vi.advanceTimersByTime(60_000);

        expect(onChange).not.toHaveBeenCalled();
    });

    it('replaces the news of losing a station with that of getting it back', () => {
        const { watcher, getToasts } = watch(crewRoleNames);
        watcher.update(without('helm'));
        vi.advanceTimersByTime(lostDelay + toastDurations.lost - 1);

        watcher.update(crewRoleNames);
        expect(getToasts()).toEqual([{ role: 'helm', change: 'back' }]);

        // It shows for its own full time, not what was left of the other's.
        vi.advanceTimersByTime(toastDurations.back - 1);
        expect(getToasts()).toHaveLength(1);
    });

    it('keeps track of several stations at once', () => {
        const { watcher, getToasts } = watch(crewRoleNames);

        watcher.update(without('helm'));
        vi.advanceTimersByTime(lostDelay / 2);
        watcher.update(without('helm', 'engineer'));
        vi.advanceTimersByTime(lostDelay);
        expect(getToasts()).toEqual([{ role: 'helm', change: 'lost' }, { role: 'engineer', change: 'lost' }]);

        watcher.update(without('engineer'));
        expect(getToasts()).toEqual([{ role: 'engineer', change: 'lost' }, { role: 'helm', change: 'back' }]);
    });

    it('takes stations that are empty to begin with as they are, but says when someone\'s there', () => {
        const { watcher, onChange, getToasts } = watch(without('science'));
        vi.advanceTimersByTime(60_000);
        expect(onChange).not.toHaveBeenCalled();

        watcher.update(crewRoleNames);
        expect(getToasts()).toEqual([{ role: 'science', change: 'back' }]);
    });

    it('drops everything when the game ends or is lost touch with, and starts afresh after', () => {
        const { watcher, onChange, getToasts } = watch(crewRoleNames);
        watcher.update(without('helm'));
        vi.advanceTimersByTime(lostDelay);
        watcher.update(without('helm', 'tactical'));

        watcher.update(null);
        expect(getToasts()).toEqual([]);
        onChange.mockClear();

        vi.advanceTimersByTime(60_000);
        watcher.update(without('helm'));
        vi.advanceTimersByTime(60_000);
        expect(onChange).not.toHaveBeenCalled();
    });
});
