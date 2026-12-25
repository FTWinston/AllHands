import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getChargePerShot } from 'common-data/features/space/utils/weaponShots';
import { AiShip } from 'src/state/AiShip';
import { MotionKeyframe } from 'src/state/MotionKeyframe';
import { SubTargetState } from 'src/state/systems/tactical/SubTargetState';
import { TargetSubTargetsState } from 'src/state/systems/tactical/TargetSubTargetsState';
import { shipSetup, setupGameRoom, TestRandom } from 'src/testUtils';
import { describe, it, expect, vi } from 'vitest';
import { createBlackboard, resolveAiConfig } from '../types';
import { TacticalOfficer, UNLOAD_WAIT_MAX_MS, UNLOAD_WAIT_MIN_MS } from './TacticalOfficer';

const rooms = setupGameRoom();

function createWorld(tacticalCards: string[], targetDistance: number, numSlots = 1) {
    const state = rooms.createState(new TestRandom().booleans(true));
    state.initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');
    const setup = { ...shipSetup('raiders'), goal: { type: 'search-and-destroy' as const }, skill: 1 };
    setup.tactical = { ...setup.tactical, numSlots, cards: tacticalCards as never, initialHandSize: tacticalCards.length };
    const ship = new AiShip(state, setup);
    state.add(ship);
    // Ship faces +x (angle 0 via shipSetup); target dead ahead.
    const enemy = new AiShip(state, { ...shipSetup('player', targetDistance, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
    state.add(enemy);
    ship.updateKnownObjects(0);

    const officer = new TacticalOfficer(ship, state, resolveAiConfig(setup as never));
    const bb = createBlackboard(setup.goal);
    bb.targetId = enemy.id;
    bb.stance = 'aggressive';
    return { state, ship, enemy, officer, bb };
}

describe('TacticalOfficer', () => {
    it('loads a weapon into an empty slot', () => {
        const { ship, officer, bb } = createWorld(['laserCannon'], 5);
        officer.think(bb, 0);
        expect(ship.tacticalState.slots[0].card?.type).toBe('laserCannon');
    });

    it('modifies a loaded slot with a modifier card', () => {
        const { ship, officer, bb } = createWorld(['fusionTorpedo', 'precisionFocus'], 60); // out of range, so charging scores too low to compete
        officer.think(bb, 0); // load
        const slot = ship.tacticalState.slots[0];
        officer.think(bb, 1000); // modify
        expect(slot.modified).toBe(true);
    });

    it('spends a weapon card to charge a loaded weapon in range', () => {
        // Capacitor Bypass can't go on a torpedo, and the AI never plays it anyway, so it's only charge.
        const { ship, officer, bb } = createWorld(['fusionTorpedo', 'capacitorBypass'], 5);
        officer.think(bb, 0); // load
        officer.think(bb, 1000); // charge scores 55
        const slot = ship.tacticalState.slots[0];
        expect(slot.charge).toBe(1);
        expect(slot.modified).toBe(false);
    });

    it('plays a modifier on a fresh weapon before charging it, as it can\'t once it has charge', () => {
        const { ship, officer, bb } = createWorld(['fusionTorpedo', 'precisionFocus'], 5);
        officer.think(bb, 0); // load
        officer.think(bb, 1000); // modifying scores 60, beating charging at 55
        const slot = ship.tacticalState.slots[0];
        expect(slot.modifierCard).toBe('precisionFocus');
        expect(slot.charge).toBe(0);
    });

    it.each([
        ['pulseArray', 'efficiency'],
        ['photonicCannon', 'reload'],
    ])('charges a %s with %s, which it has no use for as a modifier', (weapon, modifier) => {
        const { ship, officer, bb } = createWorld([weapon, modifier], 5);
        (ship.tacticalState as { powerLevel: number }).powerLevel = 5;
        officer.think(bb, 0); // load
        const slot = ship.tacticalState.slots[0];
        expect(slot.card?.type).toBe(weapon);

        officer.think(bb, 1000);

        expect(slot.modified).toBe(false);
        expect(slot.charge).toBeGreaterThan(0);
    });

    it('readies a torpedo with Low Yield once near its target, rather than having it lose its charge on the way', () => {
        for (const [distance, readied] of [[60, false], [15, true]] as const) {
            const { ship, officer, bb } = createWorld(['fusionTorpedo', 'lowYield'], distance);
            officer.think(bb, 0); // load
            officer.think(bb, 1000);
            const slot = ship.tacticalState.slots[0];
            expect(slot.modifierCard).toBe(readied ? 'lowYield' : null);
            expect(slot.hasBeenFullyCharged).toBe(readied);
        }
    });

    it('holds charging while far outside weapon range', () => {
        const { ship, officer, bb } = createWorld(['fusionTorpedo', 'precisionFocus', 'capacitorBypass'], 60); // fusionTorpedo maxRange 20
        officer.think(bb, 0); // load (45 clears threshold regardless of range)
        officer.think(bb, 1000); // modifying scores 60
        const chargeSpy = vi.spyOn(ship.tacticalState, 'chargeWeaponSlot');
        officer.think(bb, 2000); // charge would score 8 < threshold 20 → hold
        expect(chargeSpy).not.toHaveBeenCalled();
    });

    it('fires a fully charged weapon at a target in range and arc, without modifying it', () => {
        const { ship, officer, bb } = createWorld(['laserCannon'], 5);
        officer.think(bb, 0); // load
        const slot = ship.tacticalState.slots[0];
        slot.addCharge(slot.getParameter('totalCharge'), 0); // stage: fully charged

        officer.think(bb, 1000);

        expect(slot.charge).toBe(slot.getParameter('totalCharge') - getChargePerShot(slot.getParameters())); // the shot really happened
    });

    it('ejects a rechargeable weapon left without enough charge for another shot, as it only charges weapons while they load', () => {
        const { ship, officer, bb } = createWorld(['photonicCannon'], 60);
        // It costs 5.
        (ship.tacticalState as { powerLevel: number }).powerLevel = 5;
        officer.think(bb, 0); // load
        expect(ship.tacticalState.slots[0].card?.type).toBe('photonicCannon');
        const slot = ship.tacticalState.slots[0];
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        // Not enough charge left for a shot: a rechargeable weapon isn't discarded for it, as it could be topped up.
        slot.charge = 1;
        expect(slot.card).not.toBeNull();

        officer.think(bb, 1000);

        expect(slot.card).toBeNull();
    });

    it('aims at a vulnerability sub-target when one is exposed', () => {
        const { ship, enemy, officer, bb } = createWorld(['laserCannon'], 5);
        officer.think(bb, 0);
        const slot = ship.tacticalState.slots[0];
        slot.addCharge(slot.getParameter('totalCharge'), 0);

        const entry = new TargetSubTargetsState();
        entry.subTargets.push(new SubTargetState('tactical:v1', 'tactical'));
        ship.tacticalState.subTargetsByTarget.set(enemy.id, entry);

        const playSpy = vi.spyOn(ship.tacticalState, 'playCard');
        officer.think(bb, 1000);
        expect(playSpy).toHaveBeenCalledWith(expect.any(Number), 'laserCannon', 'enemy', `${enemy.id}:tactical:v1`);
    });

    describe('a weapon it can\'t use', () => {
        /** Loads and fully charges each of these weapons, one to a slot, with the target at the given distance, dead ahead. */
        function createStuck(slotted: string[], hand: string[], targetDistance: number) {
            const world = createWorld([...slotted, ...hand], targetDistance, slotted.length);
            const tactical = world.ship.tacticalState;
            slotted.forEach((type, index) => {
                const card = tactical.hand.find(candidate => candidate.type === type)!;
                (tactical as { powerLevel: number }).powerLevel = 5;
                tactical.playCard(card.id, type as never, 'weapon-slot', tactical.slots[index].id);
                tactical.slots[index].addCharge(tactical.slots[index].getParameter('totalCharge'), 0);
            });
            // The wait before unloading: 10 seconds.
            const wait = vi.spyOn(world.state.random, 'getFloat').mockReturnValue(10_000);
            return { ...world, tactical, wait };
        }

        it('unloads a charged weapon that can\'t reach the target, after a wait, when one in hand could', () => {
            const { officer, bb, tactical, wait } = createStuck(['laserCannon'], ['fusionTorpedo'], 15);
            const slot = tactical.slots[0];
            const cannon = slot.card!;

            officer.think(bb, 1000); // The wait starts.
            expect(wait).toHaveBeenCalledWith(UNLOAD_WAIT_MIN_MS, UNLOAD_WAIT_MAX_MS);
            officer.think(bb, 10_900);
            expect(slot.card).toBe(cannon);

            officer.think(bb, 11_000);
            expect(slot.card).toBeNull();
            expect(tactical.deck).toContain(cannon);

            officer.think(bb, 12_000);
            expect(slot.card?.type).toBe('fusionTorpedo');
        });

        it('doesn\'t unload it when the weapon in hand couldn\'t reach either', () => {
            const { officer, bb, tactical } = createStuck(['laserCannon'], ['laserCannon'], 15);
            const cannon = tactical.slots[0].card;

            for (let time = 1000; time <= 60_000; time += 1000) {
                officer.think(bb, time);
            }

            expect(tactical.slots[0].card).toBe(cannon);
        });

        it('doesn\'t unload a weapon that\'s still charging, however far off the target is', () => {
            const { ship, officer, bb } = createWorld(['laserCannon', 'fusionTorpedo'], 15);
            const tactical = ship.tacticalState;
            const cannon = tactical.hand.find(card => card.type === 'laserCannon')!;
            tactical.playCard(cannon.id, 'laserCannon', 'weapon-slot', tactical.slots[0].id);
            // Kept from charging it, as that isn't what's being tested.
            vi.spyOn(tactical, 'chargeWeaponSlot').mockReturnValue(false);

            for (let time = 1000; time <= 60_000; time += 1000) {
                officer.think(bb, time);
            }

            expect(tactical.slots[0].card).toBe(cannon);
        });

        it('starts the wait over when the target comes into reach', () => {
            const { enemy, officer, bb, tactical } = createStuck(['laserCannon'], ['fusionTorpedo'], 15);
            const slot = tactical.slots[0];
            const moveTo = (x: number) => {
                enemy.motion.clear();
                enemy.motion.push(new MotionKeyframe(0, x, 0, Math.PI));
            };

            officer.think(bb, 1000); // The wait starts, to end at 11 seconds.
            moveTo(5);
            // It fires, without using up its charge, or harming the target.
            vi.spyOn(slot, 'afterFiring').mockReturnValue(false);
            const fired = vi.spyOn(enemy, 'damage').mockReturnValue(0);
            officer.think(bb, 5000);
            expect(fired).toHaveBeenCalled();
            moveTo(15);

            officer.think(bb, 6000); // It starts again, to end at 16 seconds.
            officer.think(bb, 11_000);
            expect(slot.card?.type).toBe('laserCannon');

            officer.think(bb, 16_000);
            expect(slot.card).toBeNull();
        });

        it('empties the slot whose weapon is furthest from being able to fire', () => {
            const { officer, bb, tactical } = createStuck(['laserArray', 'laserCannon'], ['fusionTorpedo'], 15);

            officer.think(bb, 1000);
            officer.think(bb, 11_000);

            // The array (range 6) is further off than the cannon (range 10).
            expect(tactical.slots[0].card).toBeNull();
            expect(tactical.slots[1].card?.type).toBe('laserCannon');
        });
    });

    describe('a Tractor Beam', () => {
        /** The ship's slots, with the first holding a Tractor Beam, and the second the given weapon if any (loaded and fully charged), the target at the given distance. */
        function createTow(second: string | null, targetDistance = 5) {
            const world = createWorld(['tractorBeam', ...(second ? [second] : [])], targetDistance, 2);
            const tactical = world.ship.tacticalState;
            (tactical as { powerLevel: number }).powerLevel = 5;
            const load = (type: string, index: number) => {
                tactical.playCard(tactical.hand.find(candidate => candidate.type === type)!.id, type as never, 'weapon-slot', tactical.slots[index].id);
                tactical.slots[index].addCharge(tactical.slots[index].getParameter('totalCharge'), 0);
            };
            load('tractorBeam', 0);
            if (second) {
                load(second, 1);
            }
            return { ...world, tactical, beam: tactical.slots[0], other: tactical.slots[1] };
        }

        it('is loaded into an empty slot', () => {
            const { ship, officer, bb } = createWorld(['tractorBeam'], 5, 2);
            officer.think(bb, 0);
            expect(ship.tacticalState.slots[0].card?.type).toBe('tractorBeam');
        });

        it('is held when no other weapon can fire at the target', () => {
            const { officer, bb, tactical, beam, other } = createTow(null);
            const play = vi.spyOn(tactical, 'playCard');

            officer.think(bb, 1000);
            expect(beam.isActive).toBe(false);
            expect(play).not.toHaveBeenCalled();

            // Nor with one that's out of range, or still charging.
            const loaded = createTow('laserCannon', 15);
            loaded.officer.think(loaded.bb, 1000);
            expect(loaded.beam.isActive).toBe(false);
            expect(other.card).toBeNull();
        });

        it('is fired first, then the weapon it sets up', () => {
            const { enemy, officer, bb, beam, other } = createTow('laserCannon');

            officer.think(bb, 1000);
            expect(beam.isActive).toBe(true);
            expect(beam.activeTargetId).toBe(enemy.id);
            expect(other.charge).toBe(other.getParameter('totalCharge'));

            officer.think(bb, 2000);
            expect(other.charge).toBe(other.getParameter('totalCharge') - getChargePerShot(other.getParameters()));
        });

        it('is never fired again while active, or charged', () => {
            const { officer, bb, tactical, beam } = createTow('laserCannon');
            officer.think(bb, 1000);
            officer.think(bb, 2000);
            expect(beam.isActive).toBe(true);

            const fire = vi.spyOn(tactical, 'playWeapon');
            const charge = vi.spyOn(tactical, 'chargeWeaponSlot');
            beam.charge = 5;
            for (let time = 3000; time < 12000; time += 1000) {
                officer.think(bb, time);
            }

            expect(fire.mock.calls.filter(([slot]) => slot === beam)).toEqual([]);
            expect(charge.mock.calls.filter(([, slotId]) => slotId === beam.id)).toEqual([]);
        });

        it('is never charged while loaded, once it has decayed', () => {
            const { officer, bb, tactical, beam } = createTow(null);
            beam.charge = 5;
            const charge = vi.spyOn(tactical, 'chargeWeaponSlot');

            officer.think(bb, 1000);

            expect(charge).not.toHaveBeenCalled();
        });

        it('doesn\'t fire at a friend', () => {
            const { state, ship, enemy, officer, bb, beam } = createTow('laserCannon');
            const friend = new AiShip(state, { ...shipSetup('raiders', 5, 1), goal: { type: 'search-and-destroy' }, skill: 1 });
            state.add(friend);
            ship.updateKnownObjects(0);
            bb.targetId = friend.id;

            officer.think(bb, 1000);

            expect(beam.isActive).toBe(false);
            expect(enemy.helmState.maneuverSpeedModifier).toBe(0);
        });
    });

    it('loads a weapon that reaches the target before one that doesn\'t', () => {
        const { ship, officer, bb } = createWorld(['laserCannon', 'fusionTorpedo'], 15);

        officer.think(bb, 0);

        expect(ship.tacticalState.slots[0].card?.type).toBe('fusionTorpedo');
    });
});
