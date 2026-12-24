import { MAX_POWER_LEVEL } from 'common-data/features/ships/utils/powerLevel';
import { playerShipSetup } from 'engine/campaign/playerShipSetup';
import { CardState } from 'engine/state/CardState';
import { PlayerShip } from 'engine/state/PlayerShip';
import { seededRandom, setupGameRoom, TestRandom } from 'engine/testUtils';
import { describe, expect, it } from 'vitest';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import type { IRandom } from 'common-data/types/IRandom';

const rooms = setupGameRoom();

function createShip(random: IRandom) {
    const state = rooms.createState(random);
    const ship = new PlayerShip(state, playerShipSetup);
    state.add(ship);
    ship.startEncounter();
    // Enough to play any card, whatever power the engineer loses.
    ship.engineerState.adjustPowerLevel(100);

    const { engineerState, reactorState } = ship;

    /** Plays a new card of the given type from the engineer's hand, and says whether it was played. */
    const play = (type: CardType, target: string) => {
        const card = new CardState(ship.getCardId(), type);
        engineerState.addCardToHand(card);
        const played = engineerState.playCard(card.id, type, 'system', target) !== null;
        engineerState.removeCard(card.id);
        return played;
    };

    /** The levels of Reduced Power on each system that has any. */
    const reducedPower = () => Object.fromEntries(engineerState.systems
        .map(tile => [tile.system, tile.getEffectLevel('reducedPower')] as const)
        .filter(([, level]) => level > 0));

    const damagedCards = () => [...reactorState.hand, ...reactorState.deck].filter(card => card.isDamaged);

    /** Removes every effect from a system, as a reset does when it ends. */
    const reset = (system: ShipSystem) => engineerState.getTile(system).removeAllEffects();

    return { ship, reactorState, play, reducedPower, damagedCards, reset };
}

describe('Repairing a reactor card', () => {
    /** A ship with the first few of its reactor's cards damaged. That's in the order hull, helm, tactical, engineer, science, reactor, over and over, and they're repaired in the same order. */
    function createDamagedShip(damaged: number, resetsMoveTo: ShipSystem) {
        const world = createShip(new TestRandom().picking<{ system?: ShipSystem }>(tile => tile.system === resetsMoveTo));
        world.reactorState.adjustHealth(-damaged);
        return world;
    }

    it('gives its power back to its own system, one level for each card', () => {
        const { ship, reactorState, reducedPower } = createDamagedShip(8, 'science');
        expect(reducedPower()).toEqual({ hull: 2, helm: 2, tactical: 1, engineer: 1, science: 1, reactor: 1 });
        expect(ship.hullState.powerLevel).toBe(1);

        reactorState.adjustHealth(1);
        expect(reducedPower()).toEqual({ hull: 1, helm: 2, tactical: 1, engineer: 1, science: 1, reactor: 1 });
        expect(ship.hullState.powerLevel).toBe(2);

        reactorState.adjustHealth(7);
        expect(reducedPower()).toEqual({});
        expect(ship.hullState.powerLevel).toBe(3);
    });

    it('gives it back to the system that a reset moved the loss to', () => {
        const { ship, reactorState, reducedPower, reset } = createDamagedShip(2, 'science');
        reset('hull');
        expect(reducedPower()).toEqual({ helm: 1, science: 1 });

        reactorState.adjustHealth(1);
        expect(reducedPower()).toEqual({ helm: 1 });
        expect(ship.scienceState.powerLevel).toBe(3);

        reactorState.adjustHealth(1);
        expect(reducedPower()).toEqual({});
    });

    it('gives it back to the system that Shunt moved the loss to', () => {
        const { ship, reactorState, play, reducedPower } = createDamagedShip(2, 'tactical');
        expect(play('shunt', 'helm')).toBe(true);
        expect(reducedPower()).toEqual({ hull: 1, science: 1 });

        reactorState.adjustHealth(2);
        expect(reducedPower()).toEqual({});
        expect(ship.scienceState.powerLevel).toBe(3);
    });

    it('takes it from a system that has another\'s loss as well as its own, rather than one that only has its own', () => {
        const { reactorState, reducedPower, reset } = createDamagedShip(3, 'tactical');
        reset('hull');
        expect(reducedPower()).toEqual({ helm: 1, tactical: 2 });

        // Helm's card is still damaged, so its loss should stay.
        reactorState.adjustHealth(1);
        expect(reducedPower()).toEqual({ helm: 1, tactical: 1 });
    });

    it('keeps count of more losses on one system than it could ever have power to lose', () => {
        const { ship, reactorState, reducedPower, reset } = createDamagedShip(12, 'helm');
        reset('hull');
        reset('reactor');
        expect(reducedPower()).toEqual({ helm: 6, science: 2, tactical: 2, engineer: 2 });
        expect(6).toBeGreaterThan(MAX_POWER_LEVEL);
        expect(ship.helmState.powerLevel).toBe(0);

        reactorState.adjustHealth(12);
        expect(reducedPower()).toEqual({});
        expect(ship.helmState.powerLevel).toBe(3);
    });

    it.each([1, 2, 3, 4, 5, 6])('leaves one level for each card that\'s still damaged, whatever was done with them (seed %i)', (seed) => {
        const random = seededRandom(seed);
        const { ship, reactorState, play, reducedPower, damagedCards, reset } = createShip(random);
        const systems = [...ship.engineerState.systems];
        const powers = systems.map(tile => tile.systemState.powerLevel);
        const total = () => Object.values(reducedPower()).reduce((sum, level) => sum + level, 0);

        const steps = [
            // With no cards left, the reactor would breach.
            () => reactorState.adjustHealth(-Math.min(3, reactorState.health - 1)),
            () => reactorState.adjustHealth(-Math.min(1, reactorState.health - 1)),
            () => reactorState.adjustHealth(1),
            () => reactorState.adjustHealth(2),
            () => reactorState.fullyRepairCards(1),
            () => reset(random.pick(systems).system),
            () => play('shunt', random.pick(systems).system),
            () => damagedCards().length > 0 && play('triage', `reactor:${random.pick(damagedCards()).id}`),
        ];

        for (let i = 0; i < 300; i++) {
            random.pick(steps)();
            expect(total()).toBe(damagedCards().length);
        }

        reactorState.fullyRepairCards(reactorState.maxHealth);
        expect(reducedPower()).toEqual({});
        expect(systems.map(tile => tile.systemState.powerLevel).sort()).toEqual(powers.sort());
    });
});
