import { getTwinEngines, type ObjectAppearance } from 'common-data/features/space/types/ObjectAppearance';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { getHullDistance } from './hullEdge';

/** How far from a ship's center its engine is, if it only has the one, until its drawing has loaded. */
const defaultEngineDistance = 0.85;

/** Where each of a ship's engines is, relative to its drawing: use `getPointOnShip` to find where they are in space. */
export function getEngines(appearance: ObjectAppearance): Vector2D[] {
    const twin = getTwinEngines(appearance);

    if (twin) {
        return [{ x: twin.x, y: -twin.y }, { x: twin.x, y: twin.y }];
    }

    // A ship with a notch in its back has its engine in the notch, rather than out in the space between its tails.
    return [{ x: -getHullDistance(appearance, Math.PI, defaultEngineDistance), y: 0 }];
}

/**
 * The color of a ship's engine glow, and of the trail it leaves. The crew's own is turquoise, and any other is close to the color that the ship itself is drawn in.
 * These are all six digit hex colors, as `glow` needs.
 */
export function getEngineColor(relationship: RelationshipType) {
    switch (relationship) {
        case RelationshipType.Self:
            return '#40e0d0';
        case RelationshipType.Hostile:
            return '#ff6a3c';
        case RelationshipType.Friendly:
            return '#8cf06a';
        case RelationshipType.Neutral:
            return '#5a8cff';
        case RelationshipType.Unknown:
            return '#ffd24a';
        default:
            return '#9fb0c8';
    }
}
