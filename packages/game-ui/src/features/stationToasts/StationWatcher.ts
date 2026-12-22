import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';

/** Most dropped connections are back sooner than this, so aren't worth interrupting anyone for. In milliseconds. */
export const lostDelay = 2_000;
/** How long each toast shows for, in milliseconds. There's more to take in, and maybe to do, when a station is lost. */
export const toastDurations = { lost: 12_000, back: 5_000 };

export interface StationToast {
    role: CrewRoleName;
    /** Whether the station has just lost its crew member, or has one again. That may be someone else, taking over. */
    change: 'lost' | 'back';
}

/** Works out what to tell the bridge as crew members drop out of a game and come back, given who's there each time that changes. */
export class StationWatcher {
    private toasts: readonly StationToast[] = [];
    /** Stations known to be empty, or null until it's known who's there to begin with. */
    private empty: Set<CrewRoleName> | null = null;
    /** For each station that's only just been left, what will say so if it stays that way. */
    private readonly leaving = new Map<CrewRoleName, ReturnType<typeof setTimeout>>();
    private readonly hiding = new Map<CrewRoleName, ReturnType<typeof setTimeout>>();

    constructor(private readonly onChange: (toasts: readonly StationToast[]) => void) {}

    /** @param held The stations with someone at them, or null when there's no game underway, or we've lost touch with it. */
    update(held: readonly CrewRoleName[] | null) {
        if (!held) {
            this.reset();
            return;
        }

        if (!this.empty) {
            this.empty = new Set(crewRoleNames.filter(role => !held.includes(role)));
            return;
        }

        for (const role of crewRoleNames) {
            if (held.includes(role)) {
                clearTimeout(this.leaving.get(role));
                this.leaving.delete(role);

                if (this.empty.delete(role)) {
                    this.show({ role, change: 'back' });
                }
            } else if (!this.empty.has(role) && !this.leaving.has(role)) {
                this.leaving.set(role, setTimeout(() => {
                    this.leaving.delete(role);
                    this.empty?.add(role);
                    this.show({ role, change: 'lost' });
                }, lostDelay));
            }
        }
    }

    /** Forget everything, so that whoever is there next time is taken as how things were. */
    reset() {
        this.empty = null;
        for (const timeouts of [this.leaving, this.hiding]) {
            timeouts.forEach(timeout => clearTimeout(timeout));
            timeouts.clear();
        }
        if (this.toasts.length > 0) {
            this.setToasts([]);
        }
    }

    /** A station only ever has the one toast, as whatever happened to it last replaces what came before. */
    private show(toast: StationToast) {
        const { role, change } = toast;
        clearTimeout(this.hiding.get(role));
        this.hiding.set(role, setTimeout(() => {
            this.hiding.delete(role);
            this.setToasts(this.toasts.filter(other => other.role !== role));
        }, toastDurations[change]));

        this.setToasts([...this.toasts.filter(other => other.role !== role), toast]);
    }

    private setToasts(toasts: readonly StationToast[]) {
        this.toasts = toasts;
        this.onChange(toasts);
    }
}
