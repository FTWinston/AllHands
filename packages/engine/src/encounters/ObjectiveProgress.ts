import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { distance } from 'common-data/features/space/utils/vectors';
import { Ship } from 'src/state/Ship';
import { getHostileShips, getPlayerShips } from 'src/utils/shipQueries';
import type { GameObject } from 'src/state/GameObject';
import type { GameState } from 'src/state/GameState';
import type { ObjectiveState } from 'src/state/ObjectiveState';

/** How long an encounter is taken to last when its definition doesn't say (see `EncounterDefinition.expectedDurationMs`). */
export const defaultExpectedDurationMs = 180_000;

/**
 * Measures how far an encounter has got towards its objective, from 0 to 1, for the music to follow (see `GameState.musicProgress`).
 * It's only ever a rough guide. Each measure can go down as well as up, e.g. when reinforcements arrive, so whoever follows it should only move forwards.
 * - survive: the time held out, out of the time to hold out for.
 * - clear: the share of the hostile ships seen during the encounter that are gone, whether destroyed, departed or no longer hostile.
 * - boss: how much of its hull the boss has lost; it's all gone once the boss is.
 * - disable: how much of the health of the subject's crew systems it has lost, on average.
 * - reach: the share of the distance to the subject, from where the nearest player ship was when it was named, that's been covered.
 * - trial: the share of the trials that have been passed, which are all those before the current one.
 * - protect, recover: the time spent, out of how long the encounter is expected to last.
 *
 * Boss, disable and reach need the encounter to name the object it's about (see `Encounter.setObjectiveSubject`). Until it has, a boss counts
 * as clear, and the other two go by time, like protect.
 */
export class ObjectiveProgress {
    private readonly startTime: number;
    private readonly hostilesSeen = new Set<GameObject>();
    private subject: GameObject | null = null;
    private subjectStartDistance = 0;

    constructor(private readonly state: GameState) {
        this.startTime = state.currentTime;
    }

    /** Names the object that the objective is about: the boss, the ship to disable or the place to reach. */
    setSubject(subject: GameObject) {
        this.subject = subject;
        this.subjectStartDistance = this.distanceToSubject(subject) ?? 0;
    }

    /** How far the encounter has got towards the given objective, from 0 to 1. Expected duration is only used where progress can't be measured otherwise. */
    measure(objective: ObjectiveState | null, expectedDurationMs: number): number {
        // Every hostile is counted, whatever the objective is now, in case it changes to clear.
        for (const ship of getHostileShips(this.state)) {
            this.hostilesSeen.add(ship);
        }

        return clamp(this.measureObjective(objective, expectedDurationMs));
    }

    private measureObjective(objective: ObjectiveState | null, expectedDurationMs: number): number {
        const subject = this.subject;

        switch (objective?.type) {
            case undefined:
                return 0;
            case 'survive':
                return this.elapsedOutOf(objective.durationMs || expectedDurationMs);
            case 'clear':
                return this.hostilesGone();
            case 'boss':
                return subject ? this.hullLost(subject) : this.hostilesGone();
            case 'disable':
                return subject ? this.crewSystemsLost(subject) : this.elapsedOutOf(expectedDurationMs);
            case 'reach':
                return subject ? this.distanceCovered(subject) : this.elapsedOutOf(expectedDurationMs);
            case 'trial':
                return objective.count > 0 ? (objective.index - 1) / objective.count : 0;
            case 'protect':
            case 'recover':
                return this.elapsedOutOf(expectedDurationMs);
        }
    }

    private elapsedOutOf(durationMs: number): number {
        return durationMs > 0 ? (this.state.currentTime - this.startTime) / durationMs : 0;
    }

    private hostilesGone(): number {
        const seen = this.hostilesSeen.size;
        return seen > 0 ? 1 - getHostileShips(this.state).length / seen : 0;
    }

    private isGone(object: GameObject): boolean {
        return this.state.objects.get(object.id) !== object;
    }

    private hullLost(subject: GameObject): number {
        if (this.isGone(subject)) {
            return 1;
        }

        if (!(subject instanceof Ship)) {
            return 0;
        }

        const { health, maxHealth } = subject.hullState;
        return maxHealth > 0 ? 1 - health / maxHealth : 0;
    }

    private crewSystemsLost(subject: GameObject): number {
        if (!(subject instanceof Ship) || this.isGone(subject)) {
            return 0;
        }

        const lost = crewRoleNames.map((role) => {
            const { health, maxHealth } = subject.getCrewSystem(role);
            return maxHealth > 0 ? 1 - health / maxHealth : 0;
        });

        return lost.reduce((total, value) => total + value, 0) / lost.length;
    }

    private distanceCovered(subject: GameObject): number {
        const current = this.isGone(subject) ? null : this.distanceToSubject(subject);
        if (current === null) {
            return 0;
        }

        return this.subjectStartDistance > 0 ? 1 - current / this.subjectStartDistance : 1;
    }

    /** How far the nearest player ship is from the subject, or null if there are none. */
    private distanceToSubject(subject: GameObject): number | null {
        const now = this.state.currentTime;
        const position = subject.getPosition(now);
        const distances = getPlayerShips(this.state).map(ship => distance(position, ship.getPosition(now)));
        return distances.length > 0 ? Math.min(...distances) : null;
    }
}

function clamp(value: number): number {
    return Math.max(0, Math.min(1, value));
}
