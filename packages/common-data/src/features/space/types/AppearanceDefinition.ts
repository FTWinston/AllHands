import type { Vector2D } from './Vector2D';

/** How big a ship design is: a small craft, a capital ship, or something unusual (a hauler, a station, an alien). Explosions are sized by it. */
export type ShipSize = 'small' | 'capital' | 'unusual';

/** A ship drawing that designs can use as their appearance. Each is an svg of the same name, drawn nose-right, in its content folder. */
export interface AppearanceDefinition {
    size: ShipSize;
    /**
     * For a ship with an engine on each side, where the starboard one is on its drawing, which goes from -1 to 1 each way, with its nose to the right. The other mirrors it.
     * Left out for a ship with a single engine, in the middle of its back.
     */
    twinEngines?: Readonly<Vector2D>;
}
