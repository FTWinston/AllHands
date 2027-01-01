import { WeaponTrait } from '../../cards/types/CardTrait';
import { ShipSystem } from '../../ships/types/ShipSystem';

export interface Damage {
    amount: number;
    traits: WeaponTrait[];
    targetSystem?: ShipSystem;
    /** The id of the ship that fired. */
    sourceId?: string;
    /** Whether the hull takes none of the hit: a hit that would have been shared between a system and the hull all lands on the system, and it never lands on the hull itself. */
    sparesHull?: boolean;
    /** How much less of the hit than usual the target's shields absorb, in percent, as for an Alpha Strike's shots. */
    shieldBypassPercent?: number;
    /** How long a hacking hit hacks the system for, in ms, if that's longer than usual. */
    hackDuration?: number;
}
