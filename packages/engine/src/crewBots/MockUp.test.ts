import { ClockTimer } from '@colyseus/timer';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { playerFactionId } from 'src/campaign/factions';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { createShipSetup } from 'src/campaign/shipDesigns';
import { IdPool } from 'src/classes/IdPool';
import { AiShip } from 'src/state/AiShip';
import { GameState } from 'src/state/GameState';
import { PlayerShip } from 'src/state/PlayerShip';
import { seededRandom } from 'src/testUtils';
import { beforeEach, describe, expect, it } from 'vitest';
import { MockUp, type Contact } from './MockUp';
import type { Ship } from 'src/state/Ship';

const now = 100_000;

let state: GameState;
let ship: PlayerShip;
let hostile: AiShip;
let contact: Contact;

beforeEach(() => {
    state = new GameState(new IdPool(), new ClockTimer(false), 1, seededRandom(5));
    state.currentTime = now;
    state.initFactions([{ id: playerFactionId }, { id: 'raiders' }], playerFactionId);
    state.factionRegistry.setRelationship(playerFactionId, 'raiders', RelationshipType.Hostile);

    ship = new PlayerShip(state, playerShipSetup);
    state.add(ship);
    hostile = new AiShip(state, createShipSetup('fighter', 'raiders', { x: 5, y: 0, angle: 0 }));
    state.add(hostile);
    ship.startEncounter();
    ship.updateKnownObjects(now);
    contact = { object: hostile, relationship: RelationshipType.Hostile, hull: null, identified: [], scanOrder: [], trouble: [] };
});

const mockFor = (role: CrewRoleName, contacts: readonly Contact[] = [contact]) => new MockUp(ship, role, contacts, now);

/** Everything about a ship's systems that the engineer's screen shows. */
const describeSystems = (which: Ship) => which.engineerState.systems.map(({ system, systemState, effects }) => ({
    system,
    power: systemState.powerLevel,
    health: systemState.health,
    hand: systemState.hand.map(card => [card.id, card.type, card.isDamaged]),
    deck: systemState.deck.map(card => [card.id, card.type, card.isDamaged]),
    effects: effects.map(effect => [effect.type, effect.level]),
}));

const describeWorld = () => JSON.stringify([state.toJSON(), describeSystems(ship), describeSystems(hostile)]);

describe('a mock-up', () => {
    it('shows the engineer every system as it is', () => {
        ship.helmState.adjustPowerLevel(2);
        ship.damage({ amount: 200, traits: [], targetSystem: 'science' });
        ship.tacticalState.drawFromTop(1);
        ship.engineerState.systems.find(tile => tile.system === 'helm')!.addEffect('momentum', 3);
        ship.engineerState.repairCapacity = 2;

        const mock = mockFor('engineer', []);

        expect(describeSystems(mock.ship)).toEqual(describeSystems(ship));
        expect(mock.ship.engineerState.repairCapacity).toBe(2);
        expect(mock.ship.hullState.shield).toBe(ship.hullState.shield);
    });

    it.each(crewRoleNames)('gives %s nothing that its station can\'t see', (role) => {
        const look = () => {
            const mock = mockFor(role);
            mock.advance(3000);
            return JSON.stringify([describeSystems(mock.ship), describeSystems(mock.state.objects.get(hostile.id) as Ship)]);
        };
        const before = look();

        // None of this has been scanned, and the engineer is the only one who can see into anyone else's system.
        hostile.tacticalState.adjustPowerLevel(2);
        hostile.hullState.adjustShield(-1);
        hostile.engineerState.systems[0].addEffect('momentum', 2);
        if (role !== 'engineer') {
            const other = crewRoleNames.find(name => name !== role && name !== 'engineer')!;
            ship.getCrewSystem(other).adjustPowerLevel(1);
            ship.damage({ amount: 200, traits: [], targetSystem: other });
            ship.getCrewSystem(other).drawFromTop(1);

            // Nor does its own screen show what's next in its draw pile, or which of those are damaged.
            ship.getCrewSystem(role).deck.reverse();
        }

        expect(look()).toBe(before);
    });

    it('knows what has been scanned', () => {
        const mock = mockFor('science', [{ ...contact, scanOrder: [null, 'engineer', null, null], trouble: [{ system: 'helm', effect: 'momentum', level: 2, until: null }] }]);
        const target = mock.state.objects.get(hostile.id) as Ship;

        expect(target.engineerState.scannedSystemIndex).toBe(1);
        expect(new Set(crewRoleNames.map(role => target.getCrewSystem(role).scannedSystemIndex)).size).toBe(crewRoleNames.length);
        expect(target.engineerState.systems.find(tile => tile.system === 'helm')!.effects.map(({ type, level }) => ({ type, level }))).toEqual([{ type: 'momentum', level: 2 }]);
    });

    it.each(['science', 'tactical'] as const)('shows %s a weak point that its screen does, and what science found that opens it', (role) => {
        ship.scienceState.subscribeToSystem(hostile, 'helm');
        ship.scienceState.findVulnerability(hostile, 'helm');
        hostile.startWeakPoint('helm', 50);

        const mock = mockFor(role, [{ ...contact, identified: ['helm'] }]);
        const target = mock.state.objects.get(hostile.id) as Ship;
        expect(target.getWeakPoint('helm')).toMatchObject({ damageBonus: 50, isOpen: false });
        if (role === 'science') {
            expect(mock.ship.scienceState.identifiedVulnerability).toBe(ship.scienceState.identifiedVulnerability);
            expect(mock.ship.scienceState.canFindVulnerability).toBe(false);
        }

        // What happens to it in there doesn't happen outside.
        mock.advance(6000);
        expect(target.getWeakPoint('helm')?.isOpen).toBe(true);
        target.hitWeakPoint('helm', 10);
        expect(hostile.getWeakPoint('helm')).toMatchObject({ damageBonus: 50, isOpen: false });
        expect(ship.scienceState.canFindVulnerability).toBe(false);
    });

    it('leaves the real game alone', () => {
        const before = describeWorld();

        for (const role of crewRoleNames) {
            const mock = mockFor(role);
            const system = mock.ship.getCrewSystem(role);
            for (const card of [...system.hand]) {
                system.discardCard(card.id);
            }
            mock.ship.damage({ amount: 50, traits: [], targetSystem: role });
            mock.advance(10_000);
        }

        expect(describeWorld()).toBe(before);
    });

    it('goes the same way every time', () => {
        const play = () => {
            const mock = mockFor('engineer', []);
            mock.advance(15_000);
            return describeSystems(mock.ship);
        };

        expect(play()).toEqual(play());
    });
});
