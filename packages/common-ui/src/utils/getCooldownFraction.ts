import { Cooldown } from 'common-data/types/Cooldown';

/** How far through a cooldown a time is, from 0 to 1. It's 0 before the cooldown starts and once it's over, as well as when there isn't one. */
export function getCooldownFraction(cooldown: Cooldown | null | undefined, time: number): number {
    if (!cooldown || time <= cooldown.startTime || time >= cooldown.endTime) {
        return 0;
    }

    return (time - cooldown.startTime) / (cooldown.endTime - cooldown.startTime);
}
