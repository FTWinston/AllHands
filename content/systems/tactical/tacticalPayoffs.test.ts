import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { cumbersomeAimTime } from 'common-data/features/cards/utils/weaponTraitStats';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { lockAccuracyPerLevel, lockFadeInterval } from 'common-data/features/ships/utils/lock';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getFiringSolution } from 'common-data/features/space/utils/getFiringSolution';
import { isFacingSubTarget } from 'common-data/features/space/utils/isFacingSubTarget';
import { getCardDefinition } from 'engine/cards/getEngineCardDefinition';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { MotionKeyframe } from 'engine/state/MotionKeyframe';
import { setupGameRoom, shipSetup } from 'engine/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { holdFireDuration, holdFireLockGain, calledShotDuration, sustainedFireDuration } from './effects/tacticalEffects.shared';
import type { EngineWeaponSlotCardDefinition } from 'engine/cards/EngineCardDefinition';

const rooms = setupGameRoom();

/** A ship with two weapon slots, and an enemy dead ahead and in range for it to shoot at. */
function createFight() {
    const state = rooms.createState();
    state.initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');

    const setup = { ...shipSetup('raiders'), goal: { type: 'search-and-destroy' as const }, skill: 1 };
    setup.tactical = { ...setup.tactical, numSlots: 2 };
    const ship = new AiShip(state, setup);
    state.add(ship);

    const enemy = new AiShip(state, { ...shipSetup('player', 5, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
    state.add(enemy);
    ship.updateKnownObjects(0);

    const tactical = ship.tacticalState;
    (tactical as { powerLevel: number }).powerLevel = 5;

    const tile = ship.engineerState.getTile('tactical');

    /** Adds a card of the given type to the hand and plays it, on the enemy unless it's given another target. Says whether it was played. */
    const play = (cardType: CardType, targetId = cardDefinitions[cardType].targetType === 'enemy' ? enemy.id : '') => {
        const card = new CardState(ship.getCardId(), cardType);
        tactical.addCardToHand(card);
        const played = tactical.playCard(card.id, cardType, cardDefinitions[cardType].targetType, targetId) !== null;
        if (!played) {
            tactical.removeCard(card.id);
        }
        return played;
    };

    /** Loads a weapon into a slot, with a modifier played on it first if one is given, then all the charge it can hold. */
    const load = (cardType: CardType, slotIndex: number, modifier?: CardType) => {
        const slot = tactical.slots[slotIndex];
        play(cardType, slot.id);
        if (modifier) {
            expect(play(modifier, slot.id)).toBe(true);
        }
        slot.addCharge(slot.getParameter('totalCharge'), state.currentTime);
        return slot;
    };

    /** Moves the game clock on, and has tactical catch up with it. */
    const wait = (duration: number) => {
        state.currentTime += duration;
        ship.engineerState.update(state.currentTime);
        tactical.update(state.currentTime);
    };

    /** Tries to fire the weapon in a slot at the enemy, aimed at a system if given. Says whether it fired. */
    const fire = (slotIndex: number, system?: string) => {
        const slot = tactical.slots[slotIndex];
        return tactical.playWeapon(slot, slot.card!.type as never, system ? `${enemy.id}:${system}` : enemy.id) !== null;
    };

    return { state, ship, enemy, tactical, tile, play, load, wait, fire };
}

describe('Siege Lance', () => {
    it('takes modifiers', () => {
        const { load } = createFight();
        const slot = load('siegeLance', 0, 'precisionFocus');

        expect(slot.modifierCard).toBe('precisionFocus');
    });
});

describe('cumbersome weapons', () => {
    /** A fight with a loaded Siege Lance, and what each of its shots does. */
    const createSiege = () => {
        const fight = createFight();
        const damage = vi.spyOn(fight.enemy, 'damage').mockReturnValue(0);
        const slot = fight.load('siegeLance', 0);
        slot.adjustParameter('accuracy', 100);
        // It's been in position for a long time, which doesn't count.
        fight.wait(cumbersomeAimTime * 2);

        /** Puts the enemy a number of cells ahead. */
        const moveEnemy = (x: number) => {
            fight.enemy.setMotion(new MotionKeyframe(fight.state.currentTime, x, 0, 0));
            fight.ship.updateKnownObjects(fight.state.currentTime);
        };
        return { ...fight, damage, slot, moveEnemy };
    };

    it('hold their aim for 2s once fired, then shoot', () => {
        const { state, damage, slot, wait, fire } = createSiege();
        expect(slot.aim).toBeNull();

        expect(fire(0)).toBe(true);
        expect(slot.aim).toMatchObject({ startTime: state.currentTime, endTime: state.currentTime + cumbersomeAimTime });
        expect(slot.charge).toBe(12);
        // It's busy until then.
        expect(fire(0)).toBe(false);

        wait(cumbersomeAimTime - 1);
        expect(damage).not.toHaveBeenCalled();
        wait(1);
        expect(damage).toHaveBeenCalledOnce();
        expect(damage.mock.calls[0][0].amount).toBe(90);
        expect(slot.aim).toBeNull();
        expect(slot.card).toBeNull();
    });

    it('call off the shot, keeping their charge, if the target gets out of reach, and can be fired again', () => {
        const { damage, slot, wait, fire, moveEnemy } = createSiege();
        fire(0);
        wait(1500);
        moveEnemy(100);
        wait(100);
        expect(slot.aim).toBeNull();
        expect(slot.charge).toBe(12);

        moveEnemy(5);
        wait(cumbersomeAimTime);
        expect(damage).not.toHaveBeenCalled();

        expect(fire(0)).toBe(true);
        wait(cumbersomeAimTime);
        expect(damage).toHaveBeenCalledOnce();
    });

    it('call off the shot if weapons are held, or the ship they\'re aiming at makes them lose their aim', () => {
        const held = createSiege();
        held.fire(0);
        held.play('holdFire');
        held.wait(1);
        expect(held.slot.isAiming).toBe(false);
        expect(held.slot.charge).toBe(12);

        const juked = createSiege();
        juked.fire(0);
        juked.tactical.loseAimOn(juked.enemy.id);
        juked.wait(cumbersomeAimTime);
        expect(juked.damage).not.toHaveBeenCalled();
        expect(juked.slot.charge).toBe(12);
    });

    it.each([RelationshipType.Neutral, RelationshipType.Friendly])('call off the shot, keeping their charge, if a hostile target stands down (relationship %i)', (relationship) => {
        const { state, enemy, tactical, damage, slot, wait, fire } = createSiege();
        fire(0);
        wait(1500);
        state.factionRegistry.setRelationship('raiders', 'player', relationship);
        wait(1);
        expect(slot.isAiming).toBe(false);
        expect(slot.charge).toBe(12);

        // The same goes for one that's part of an Alpha Strike.
        state.factionRegistry.setRelationship('raiders', 'player', RelationshipType.Hostile);
        tactical.addLock(enemy, 1);
        expect(tactical.fireVolley(20)).toBe(1);
        state.factionRegistry.setRelationship('raiders', 'player', relationship);
        wait(cumbersomeAimTime);
        expect(slot.charge).toBe(12);
        expect(damage).not.toHaveBeenCalled();
    });

    it('still shoot at a target that wasn\'t hostile to begin with, as that\'s on purpose', () => {
        const { state, damage, wait, fire } = createSiege();
        state.factionRegistry.setRelationship('raiders', 'player', RelationshipType.Neutral);
        expect(fire(0)).toBe(true);
        wait(cumbersomeAimTime);
        expect(damage).toHaveBeenCalledOnce();
    });

    it('shoot at what they were aimed at, or not at all if it can no longer be aimed at', () => {
        const { enemy, tactical, damage, slot, wait, fire } = createSiege();
        tactical.setSystemSubTargets(enemy.id, ['reactor']);
        tactical.subTargetsByTarget.get(enemy.id)!.subTargets.forEach(subTarget => Object.assign(subTarget, { aspect: null }));
        expect(fire(0, 'reactor')).toBe(true);
        tactical.setSystemSubTargets(enemy.id, []);
        tactical.subTargetsByTarget.get(enemy.id)?.subTargets.clear();
        wait(cumbersomeAimTime);
        expect(damage).not.toHaveBeenCalled();
        expect(slot.charge).toBe(12);

        tactical.setSystemSubTargets(enemy.id, ['reactor']);
        tactical.subTargetsByTarget.get(enemy.id)!.subTargets.forEach(subTarget => Object.assign(subTarget, { aspect: null }));
        fire(0, 'reactor');
        wait(cumbersomeAimTime);
        expect(damage.mock.calls[0][0].targetSystem).toBe('reactor');
    });

    it('are emptied by being ejected while they aim, without shooting', () => {
        const { tactical, damage, slot, wait, fire } = createSiege();
        fire(0);
        tactical.ejectWeapon(slot.id);
        wait(cumbersomeAimTime);
        expect(slot.aim).toBeNull();
        expect(damage).not.toHaveBeenCalled();
    });

    it('don\'t hold back other weapons', () => {
        const { slot, load, wait, fire, enemy } = createSiege();
        load('laserCannon', 1);
        fire(0);

        expect(fire(1)).toBe(true);
        expect(enemy.damage).toHaveBeenCalledOnce();
        wait(1);
        expect(slot.isAiming).toBe(true);
    });

    it('shoot at once while the helm is holding the ship steady, even if that starts while they aim', () => {
        const steady = createSiege();
        steady.ship.helmState.adjustEffectLevel('holdingSteady', 20);
        expect(steady.fire(0)).toBe(true);
        expect(steady.damage).toHaveBeenCalledOnce();

        const steadied = createSiege();
        steadied.fire(0);
        steadied.wait(500);
        expect(steadied.damage).not.toHaveBeenCalled();
        steadied.ship.helmState.adjustEffectLevel('holdingSteady', 20);
        steadied.wait(1);
        expect(steadied.damage).toHaveBeenCalledOnce();
    });

    it('hold their aim in an Alpha Strike too, while other weapons shoot at once, then get the bonus of the Lock it spent', () => {
        const { enemy, tactical, damage, slot, load, wait } = createSiege();
        const cannon = load('laserCannon', 1);
        cannon.charge = 2;
        slot.adjustParameter('accuracy', -150);
        const shots = vi.spyOn(getCardDefinition('siegeLance') as EngineWeaponSlotCardDefinition, 'fire').mockReturnValue(true);
        tactical.addLock(enemy, 2);

        expect(tactical.fireVolley(20)).toBe(2);
        expect(damage).toHaveBeenCalledOnce();
        expect(shots).not.toHaveBeenCalled();
        expect(slot.isAiming).toBe(true);
        expect(tactical.lockLevel).toBe(0);

        wait(cumbersomeAimTime);
        expect(shots).toHaveBeenCalledOnce();
        // 20% for each of the 2 levels, and their accuracy.
        expect(shots.mock.calls[0][3].damage).toBe(126);
        expect(shots.mock.calls[0][4]).toBe(50 + 2 * lockAccuracyPerLevel);
        expect(slot.card).toBeNull();
        shots.mockRestore();
    });

    it('hold their aim for an Alpha Strike when they\'re only part-charged, and go on charging if the shot is called off', () => {
        const { enemy, tactical, damage, load, wait, moveEnemy } = createSiege();
        const fireVolley = () => {
            const slot = load('siegeLance', 1);
            slot.hasBeenFullyCharged = false;
            slot.charge = 10;
            tactical.slots[0].clear();
            tactical.addLock(enemy, 1);
            expect(tactical.fireVolley(20)).toBe(1);
            expect(slot.isAiming).toBe(true);
            return slot;
        };

        const first = fireVolley();
        first.adjustParameter('accuracy', 100);
        wait(cumbersomeAimTime);
        expect(damage.mock.calls.map(([hit]) => hit.amount)).toEqual([108]);
        expect(first.card).toBeNull();

        const second = fireVolley();
        moveEnemy(-5);
        wait(1);
        expect(second.isAiming).toBe(false);
        expect(second.charge).toBe(10);
        expect(second.canBeCharged()).toBe(true);
    });

    it('join an Alpha Strike without starting over, if they\'re aiming at its target already', () => {
        const { enemy, tactical, damage, wait, fire } = createSiege();
        fire(0);
        wait(1500);
        tactical.addLock(enemy, 1);
        expect(tactical.fireVolley(20)).toBe(1);

        wait(500);
        expect(damage.mock.calls.map(([hit]) => hit.amount)).toEqual([108]);
    });
});

describe('Hold Fire', () => {
    it('is refused with no target', () => {
        const { tactical, play } = createFight();

        expect(play('holdFire', '')).toBe(false);
        expect(tactical.holdingFire).toBe(false);
    });

    it('gives Lock on the ship it was played on, though there was none on it before', () => {
        const { enemy, tactical, play, wait } = createFight();

        expect(play('holdFire')).toBe(true);
        wait(holdFireDuration);

        expect(tactical.lockLevel).toBe(holdFireLockGain);
        expect(tactical.lockTargetId).toBe(enemy.id);
    });

    it('keeps Lock from fading while it lasts', () => {
        const { tactical, tile, play, wait } = createFight();
        play('acquireLock');
        wait(lockFadeInterval - 1000);
        play('holdFire');

        // Its time would have run out during this, which is cut short.
        wait(holdFireDuration - 1);
        expect(tactical.lockLevel).toBe(1);
        tile.removeEffect('holdingFire', 'early');
        expect(tactical.lockLevel).toBe(1);

        // It then starts over.
        wait(lockFadeInterval - 1);
        expect(tactical.lockLevel).toBe(1);
        wait(1);
        expect(tactical.lockLevel).toBe(0);
    });

    it('stops weapons firing for 6s, then gives 2 Lock on the target', () => {
        const { enemy, tactical, play, load, wait, fire } = createFight();
        load('laserCannon', 0);
        play('acquireLock');
        expect(play('holdFire')).toBe(true);
        expect(tactical.holdingFire).toBe(true);

        expect(fire(0)).toBe(false);
        expect(tactical.fireVolley(20)).toBe(0);

        wait(holdFireDuration - 1);
        expect(tactical.holdingFire).toBe(true);
        expect(tactical.lockLevel).toBe(1);

        wait(1);
        expect(tactical.holdingFire).toBe(false);
        expect(tactical.lockLevel).toBe(1 + holdFireLockGain);
        expect(tactical.lockTargetId).toBe(enemy.id);
        expect(fire(0)).toBe(true);
    });

    it('can\'t be played again while it lasts', () => {
        const { play } = createFight();
        play('acquireLock');

        expect(play('holdFire')).toBe(true);
        expect(play('holdFire')).toBe(false);
    });
});

describe('Called Shot', () => {
    it('is refused without Lock', () => {
        const { play } = createFight();

        expect(play('calledShot')).toBe(false);
    });

    it('is refused on a ship other than the locked one', () => {
        const { state, ship, tactical, play } = createFight();
        const other = new AiShip(state, { ...shipSetup('player', 5, 2), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(other);
        ship.updateKnownObjects(0);
        play('acquireLock');

        expect(play('calledShot', other.id)).toBe(false);
        expect(tactical.lockLevel).toBe(1);
    });

    it('spends a level of Lock, and makes every crew system of the locked ship something to aim at', () => {
        const { enemy, tactical, play } = createFight();
        play('acquireLock');
        play('acquireLock');

        expect(tactical.subTargetsByTarget.get(enemy.id)).toBeUndefined();
        expect(play('calledShot')).toBe(true);

        expect(tactical.lockLevel).toBe(1);
        expect(tactical.subTargetsByTarget.get(enemy.id)!.subTargets.map(subTarget => subTarget.system).sort()).toEqual([...crewRoleNames].sort());
    });

    it('lets systems on the far side of the ship be hit, even ones science had identified, until it\'s used', () => {
        const { enemy, tactical, play, load, fire } = createFight();
        tactical.setSystemSubTargets(enemy.id, [...crewRoleNames]);
        load('laserCannon', 0);
        const solution = getFiringSolution(tactical.getShip().motion, enemy.motion, tactical.getWorld().currentTime);
        const hidden = () => tactical.subTargetsByTarget.get(enemy.id)!.subTargets.filter(subTarget => !isFacingSubTarget(solution!.targetAspect, subTarget)).map(subTarget => subTarget.system);

        const [farSystem] = hidden();
        expect(farSystem).toBeDefined();
        expect(fire(0, farSystem)).toBe(false);

        play('acquireLock');
        play('calledShot');
        expect(hidden()).toEqual([]);
        expect(fire(0, farSystem)).toBe(true);

        expect(hidden()).toEqual([farSystem]);
        expect(fire(0, farSystem)).toBe(false);
    });

    it('can\'t be called again until it\'s used, and tactical\'s client is told so', () => {
        const { enemy, tactical, play, load, fire } = createFight();
        load('laserCannon', 0);
        vi.spyOn(enemy, 'damage').mockReturnValue(0);
        for (let i = 0; i < 3; i++) {
            play('acquireLock');
        }
        expect(tactical.calledShotTargetId).toBe('');

        expect(play('calledShot')).toBe(true);
        expect(tactical.calledShotTargetId).toBe(enemy.id);
        expect(play('calledShot')).toBe(false);
        expect(tactical.lockLevel).toBe(2);

        fire(0);
        expect(tactical.calledShotTargetId).toBe('');
        expect(play('calledShot')).toBe(true);
    });

    it('is used up by the next shot at the ship, which can be aimed at any system', () => {
        const { enemy, tactical, play, load, fire } = createFight();
        load('laserCannon', 0);
        for (let i = 0; i < 3; i++) {
            play('acquireLock');
        }
        play('calledShot');

        const health = enemy.scienceState.health;
        expect(fire(0, 'science')).toBe(true);
        expect(enemy.scienceState.health).toBeLessThan(health);

        expect(tactical.subTargetsByTarget.get(enemy.id)!.subTargets.length).toBe(0);
    });

    it('runs out after 10s, leaving the systems that science had identified', () => {
        const { enemy, tactical, play, wait } = createFight();
        tactical.setSystemSubTargets(enemy.id, ['helm']);
        for (let i = 0; i < 3; i++) {
            play('acquireLock');
        }
        play('calledShot');
        expect(tactical.subTargetsByTarget.get(enemy.id)!.subTargets.length).toBe(4);

        wait(calledShotDuration);

        expect(tactical.subTargetsByTarget.get(enemy.id)!.subTargets.map(subTarget => subTarget.system)).toEqual(['helm']);
    });

    it('doesn\'t lose the systems science identifies while it lasts', () => {
        const { enemy, tactical, play } = createFight();
        for (let i = 0; i < 3; i++) {
            play('acquireLock');
        }
        play('calledShot');
        tactical.setSystemSubTargets(enemy.id, ['helm']);

        expect(tactical.subTargetsByTarget.get(enemy.id)!.subTargets.length).toBe(4);
    });
});

describe('Sustained Fire', () => {
    /** Loads a weapon in each slot, the first with Sustained Fire on it, with plenty of shots each. The enemy would be destroyed by them, so they're stopped from landing. */
    const createSteadyFight = () => {
        const fight = createFight();
        vi.spyOn(fight.enemy, 'damage').mockReturnValue(0);
        const steady = fight.load('laserCannon', 0, 'sustainedFire');
        const other = fight.load('laserCannon', 1);
        for (const slot of [steady, other]) {
            slot.adjustParameter('totalCharge', 20);
            slot.receiveCharge(20, 0);
        }
        return { ...fight, steady, other };
    };

    it('makes every weapon 20% more accurate from its first shot on, and no more than that', () => {
        const { steady, other, fire } = createSteadyFight();
        // Sustained Fire adds nothing until the weapon fires.
        expect(steady.getParameter('accuracy')).toBe(0);

        for (let i = 0; i < 3; i++) {
            expect(fire(0)).toBe(true);
            expect([steady.getParameter('accuracy'), other.getParameter('accuracy')]).toEqual([20, 20]);
        }
    });

    it('is only started by the weapon it\'s on', () => {
        const { steady, other, fire } = createSteadyFight();
        fire(1);
        expect(other.getParameter('accuracy')).toBe(0);

        fire(0);
        expect(steady.getParameter('accuracy')).toBe(20);
    });

    it('goes on for weapons loaded later, until 30s pass without a shot', () => {
        const { tactical, steady, other, load, fire, wait } = createSteadyFight();
        fire(0);
        tactical.ejectWeapon(steady.id);
        expect(steady.getParameter('accuracy')).toBe(0);
        const next = load('laserCannon', 0);
        expect(next.getParameter('accuracy')).toBe(20);

        wait(sustainedFireDuration - 1);
        fire(1);
        wait(sustainedFireDuration - 1);
        expect(next.getParameter('accuracy')).toBe(20);

        wait(1);
        expect(next.getParameter('accuracy')).toBe(0);
        expect(other.getParameter('accuracy')).toBe(0);
        fire(1);
        expect(next.getParameter('accuracy')).toBe(0);
    });
});

describe('Cripple', () => {
    it('hacks a system for longer the more negative effects there were on it', () => {
        const { state, enemy, tactical, load, fire } = createFight();
        tactical.setSystemSubTargets(enemy.id, ['science']);
        const science = enemy.engineerState.systems.find(tile => tile.system === 'science')!;
        science.addEffect('feedback');
        science.addEffect('chronitonSaturation');
        load('laserCannon', 0, 'cripple');

        expect(fire(0, 'science')).toBe(true);

        const hacked = science.effects.find(effect => effect.type === 'hacked');
        expect(hacked?.progress?.endTime).toBe(state.currentTime + 8000);
    });
});

describe('Disabling Shot', () => {
    it.each(['disablingShot', 'cripple'] as const)('is refused by a Pulse Array, whose many shots could keep a system hacked for good, as is Cripple (%s)', (modifier) => {
        const { tactical, play } = createFight();
        const slot = tactical.slots[0];
        play('pulseArray', slot.id);

        expect(play(modifier, slot.id)).toBe(false);
        expect(slot.modified).toBe(false);
    });

    it('lets a hit damage the system aimed at without touching the hull', () => {
        const { enemy, tactical, load, fire } = createFight();
        tactical.setSystemSubTargets(enemy.id, ['science']);
        load('laserCannon', 0, 'disablingShot');
        const hull = enemy.hullState.health;
        const science = enemy.scienceState.health;

        expect(fire(0, 'science')).toBe(true);

        expect(enemy.hullState.health).toBe(hull);
        expect(enemy.scienceState.health).toBeLessThan(science);
    });

    it('does damage the hull for a shot without it', () => {
        const { enemy, tactical, load, fire } = createFight();
        tactical.setSystemSubTargets(enemy.id, ['science']);
        load('laserCannon', 0);
        const hull = enemy.hullState.health;

        expect(fire(0, 'science')).toBe(true);

        expect(enemy.hullState.health).toBeLessThan(hull);
    });

    it('never lands an unaimed hit on the hull', () => {
        const { enemy, load, fire } = createFight();
        const slot = load('laserCannon', 0, 'disablingShot');
        // Plenty of shots, of the same charge each.
        slot.adjustParameter('totalCharge', 20);
        slot.adjustParameter('shots', 10);
        slot.addCharge(20, 0);
        const hull = enemy.hullState.health;

        // Whatever system the game's random picks, the hull is spared.
        for (let i = 0; i < 6; i++) {
            fire(0);
        }

        expect(enemy.hullState.health).toBe(hull);
    });
});

describe('Telemetry Round', () => {
    it('shows science the system a hit landed on, as a scan would', () => {
        const { ship, enemy, tactical, load, fire } = createFight();
        tactical.setSystemSubTargets(enemy.id, ['helm']);
        load('laserCannon', 0, 'telemetryRound');
        expect(ship.scienceState.getScannedSystemTarget()).toBeNull();

        expect(fire(0, 'helm')).toBe(true);

        expect(ship.scienceState.getScannedSystemTarget()).toEqual({ ship: enemy, system: 'helm' });
    });

    it('lands each unaimed hit on a system that science hasn\'t identified, until none are left', () => {
        const { ship, enemy, load, fire } = createFight();
        ship.scienceState.subscribeToSystem(enemy, 'engineer');
        const slot = load('laserCannon', 0, 'telemetryRound');
        // An enemy that lasts, and plenty of shots, of the same charge each.
        enemy.hullState.applyDamage.addHandler('unhurt', false, () => 0);
        slot.adjustParameter('totalCharge', 20);
        slot.addCharge(20, 0);
        const unidentified = () => crewRoleNames.filter(system => !ship.scienceState.hasRevealed(enemy, system)).length;
        expect(unidentified()).toBe(3);

        for (const left of [2, 1, 0, 0]) {
            expect(fire(0)).toBe(true);
            expect(unidentified()).toBe(left);
        }
    });

    it('still lands an aimed hit on the system aimed at', () => {
        const { ship, enemy, tactical, load, fire } = createFight();
        ship.scienceState.subscribeToSystem(enemy, 'helm');
        tactical.setSystemSubTargets(enemy.id, ['helm']);
        load('laserCannon', 0, 'telemetryRound');

        fire(0, 'helm');

        expect(crewRoleNames.filter(system => ship.scienceState.hasRevealed(enemy, system))).toEqual(['helm']);
    });

    it('does nothing without the modifier', () => {
        const { ship, enemy, load, fire } = createFight();
        load('laserCannon', 0);

        fire(0, 'helm');

        expect(ship.scienceState.getScannedSystemTarget()).toBeNull();
        expect(enemy).toBeDefined();
    });

    it('identifies the system for tactical to aim at, but leaves science\'s scan alone, if it\'s scanning something already', () => {
        const { ship, enemy, tactical, load } = createFight();
        ship.scienceState.subscribeToSystem(enemy, 'engineer');
        load('laserCannon', 0, 'telemetryRound');
        const { insight } = ship.scienceState;
        const systems = () => tactical.subTargetsByTarget.get(enemy.id)!.subTargets.map(subTarget => subTarget.system);
        expect(systems()).toEqual(['engineer']);

        enemy.damage({ amount: 1, traits: ['telemetry'], targetSystem: 'helm', sourceId: ship.id });

        expect(ship.scienceState.getScannedSystemTarget()).toEqual({ ship: enemy, system: 'engineer' });
        expect(systems().sort()).toEqual(['engineer', 'helm']);
        expect(ship.scienceState.insight).toBe(insight + 1);

        // Hitting it again teaches science nothing new.
        enemy.damage({ amount: 1, traits: ['telemetry'], targetSystem: 'helm', sourceId: ship.id });
        expect(ship.scienceState.insight).toBe(insight + 1);
    });

    it('doesn\'t mix up the systems of the ship being scanned with those of another that\'s hit', () => {
        const { state, ship, enemy, tactical } = createFight();
        const other = new AiShip(state, { ...shipSetup('player', 5, 1), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(other);
        ship.updateKnownObjects(0);
        ship.scienceState.subscribeToSystem(enemy, 'engineer');
        const identified = () => [...ship.scienceState.systemOrderByTarget.get(enemy.id)!.order];
        const before = identified();

        other.damage({ amount: 1, traits: ['telemetry'], targetSystem: 'helm', sourceId: ship.id });

        expect(identified()).toEqual(before);
        expect(tactical.subTargetsByTarget.get(other.id)!.subTargets.map(subTarget => subTarget.system)).toEqual(['helm']);
    });
});
