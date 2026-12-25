import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';

/** What one crew member knows about a loaded weapon from being told: enough to fly the ship so it can fire. */
export interface HeardWeapon {
    charged: boolean;
    parameters: Readonly<Partial<Record<string, number>>>;
}

interface Heard<T> {
    value: T;
    heardAt: number;
}

/** How long a request for power stands without being repeated. */
const powerRequestDuration = 6000;

/**
 * What the crew have told each other. Stations can't see each other's screens, so anything one needs to know from another goes through here,
 * and arrives only after the time it takes to say it.
 */
export class CrewTalk {
    private weapons: Heard<HeardWeapon[]>[] = [];
    private readonly power = new Map<CrewRoleName, { level: number; heardAt: number; expires: number }>();

    constructor(private readonly delayMs: number) {}

    sayWeapons(weapons: HeardWeapon[], now: number) {
        const last = this.weapons[this.weapons.length - 1];
        if (last && JSON.stringify(last.value) === JSON.stringify(weapons)) {
            return;
        }

        this.weapons.push({ value: weapons, heardAt: now + this.delayMs });
    }

    heardWeapons(now: number): HeardWeapon[] {
        while (this.weapons.length > 1 && this.weapons[1].heardAt <= now) {
            this.weapons.shift();
        }

        const first = this.weapons[0];
        return first && first.heardAt <= now ? first.value : [];
    }

    askForPower(system: CrewRoleName, level: number, now: number) {
        const existing = this.power.get(system);
        const standing = existing && existing.expires > now;
        this.power.set(system, {
            level: standing ? Math.max(existing.level, level) : level,
            heardAt: standing ? existing.heardAt : now + this.delayMs,
            expires: now + this.delayMs + powerRequestDuration,
        });
    }

    heardPowerRequests(now: number): { system: CrewRoleName; level: number; expires: number }[] {
        return [...this.power]
            .filter(([, request]) => request.heardAt <= now && request.expires > now)
            .map(([system, { level, expires }]) => ({ system, level, expires }));
    }
}
