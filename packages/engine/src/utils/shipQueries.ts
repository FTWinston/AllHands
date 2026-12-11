import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { AiShip } from 'src/state/AiShip';
import { PlayerShip } from 'src/state/PlayerShip';
import type { GameObject } from 'src/state/GameObject';
import type { World } from 'src/state/World';

export function getPlayerShips(state: World): PlayerShip[] {
    return [...state.objects.values()].filter((object): object is PlayerShip => object instanceof PlayerShip);
}

export function isHostileShip(state: World, object: GameObject): object is AiShip {
    return object instanceof AiShip
        && (state.playerFaction === null
            || state.factionRegistry.getRelationshipBetween(state.playerFaction, object.faction) === RelationshipType.Hostile);
}

export function getHostileShips(state: World): AiShip[] {
    return [...state.objects.values()].filter((object): object is AiShip => isHostileShip(state, object));
}
