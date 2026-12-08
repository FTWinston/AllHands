import { ShipSystem } from './ShipSystem';

/** Sent to every client on a crew whenever their ship is hit. */
export interface ShipHit {
    /** How much damage got through the shields. Zero if they absorbed it all. */
    damage: number;
    /** The system the hit landed on. A share of any damage to another system goes to the hull as well. */
    system: ShipSystem;
}
