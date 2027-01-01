import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { createShipSetup } from 'src/campaign/shipDesigns';
import { AiShip } from 'src/state/AiShip';
import { PlayerShip } from 'src/state/PlayerShip';
import { seededRandom, setupGameRoom } from 'src/testUtils';
import { expect, it } from 'vitest';

const rooms = setupGameRoom();

it.each(['bulwark', 'flagship'] as const)('a %s locks onto the crew\'s ship early in a fight', (design) => {
    const state = rooms.createState(seededRandom(1));
    state.initFactions([{ id: 'player' }, { id: 'raiders', relations: { player: RelationshipType.Hostile } }], 'player');
    const ship = new PlayerShip(state, playerShipSetup);
    state.add(ship);
    const enemy = new AiShip(state, createShipSetup(design, 'raiders', { x: 8, y: 0, angle: Math.PI }));
    state.add(enemy);
    ship.startEncounter();
    enemy.startEncounter();

    for (let elapsed = 0; elapsed < 20_000 && ship.locksAgainst.size === 0; elapsed += 50) {
        state.tick(50);
    }

    expect(Object.fromEntries(ship.locksAgainst)).toEqual({ [enemy.id]: 1 });
});
