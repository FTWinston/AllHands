import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { lockAccuracyPerLevel, lockFadeInterval } from 'common-data/features/ships/utils/lock';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getCardEvaluator } from 'engine/ai/evaluators';
import { getCardDefinition } from 'engine/cards/getEngineCardDefinition';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { MotionKeyframe } from 'engine/state/MotionKeyframe';
import { setupGameRoom, shipSetup } from 'engine/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { effects as sharedEffects } from './effects/tacticalEffects.shared';
import type { EngineWeaponSlotCardDefinition } from 'engine/cards/EngineCardDefinition';

const rooms = setupGameRoom();

const maxLock = sharedEffects.lock.maxLevel;

/** A ship with two weapon slots and the given tactical hand, and an enemy for it to shoot at: dead ahead and in range, unless placed elsewhere. */
function createFight(tacticalCards: CardType[], enemyX = 5, enemyY = 0) {
    const state = rooms.createState();
    state.initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');

    const setup = { ...shipSetup('raiders'), goal: { type: 'search-and-destroy' as const }, skill: 1 };
    setup.tactical = { ...setup.tactical, numSlots: 2, cards: tacticalCards, initialHandSize: tacticalCards.length };
    const ship = new AiShip(state, setup);
    state.add(ship);

    const addEnemy = (x: number, y: number) => {
        const enemy = new AiShip(state, { ...shipSetup('player', x, y), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(enemy);
        ship.updateKnownObjects(0);
        return enemy;
    };
    const enemy = addEnemy(enemyX, enemyY);

    const tactical = ship.tacticalState;
    (tactical as { powerLevel: number }).powerLevel = 5;
    const tile = ship.engineerState.systems.find(candidate => candidate.system === 'tactical')!;

    /** Adds a card to the hand if there's none of its type there, and plays it, on the enemy unless it's given another target. Says whether it was played. */
    const play = (cardType: CardType, targetId = cardDefinitions[cardType].targetType === 'enemy' ? enemy.id : '') => {
        let card = tactical.hand.find(candidate => candidate.type === cardType);
        if (!card) {
            card = new CardState(ship.getCardId(), cardType);
            tactical.addCardToHand(card);
        }
        return tactical.playCard(card.id, cardType, cardDefinitions[cardType].targetType, targetId) !== null;
    };

    /** Adds a card to the hand if there's none of its type there, and spends it on a weapon slot's charge meter. Says whether it was spent. */
    const spend = (cardType: CardType, slotId: string) => {
        let card = tactical.hand.find(candidate => candidate.type === cardType);
        if (!card) {
            card = new CardState(ship.getCardId(), cardType);
            tactical.addCardToHand(card);
        }
        return tactical.chargeWeaponSlot(card.id, slotId);
    };

    /** Loads a weapon from the hand into a slot, with the given charge: all it can hold, unless told otherwise. */
    const load = (cardType: CardType, slotIndex: number, charge?: number) => {
        const slot = tactical.slots[slotIndex];
        play(cardType, slot.id);
        slot.addCharge(charge ?? slot.getParameter('totalCharge'), state.currentTime);
        return slot;
    };

    /** Moves the game clock on, and has tactical catch up with it. */
    const wait = (duration: number) => {
        state.currentTime += duration;
        tactical.update(state.currentTime);
    };

    return { state, ship, enemy, addEnemy, tactical, tile, play, spend, load, wait };
}

describe('Lock', () => {
    it('is a levelled effect on tactical, held against the ship that was locked, which tactical\'s own state shows', () => {
        const { enemy, tactical, tile, play, load } = createFight(['laserCannon']);
        load('laserCannon', 0);

        expect(play('acquireLock')).toBe(true);
        expect(play('acquireLock')).toBe(true);

        expect(tile.getEffectLevel('lock')).toBe(2);
        expect(tactical.lockLevel).toBe(2);
        expect(tactical.lockTargetId).toBe(enemy.id);
    });

    it('can\'t be gained on nothing', () => {
        const { tactical, play } = createFight([]);

        expect(play('acquireLock', '')).toBe(false);
        expect(tactical.lockLevel).toBe(0);
    });

    it(`stops at ${maxLock} levels, keeping the card that would have gone over`, () => {
        const { tactical, play, load } = createFight(['laserCannon']);
        load('laserCannon', 0);

        for (let i = 0; i < maxLock; i++) {
            expect(play('acquireLock')).toBe(true);
        }

        expect(play('acquireLock')).toBe(false);
        expect(tactical.lockLevel).toBe(maxLock);
        expect(tactical.hand.some(card => card.type === 'acquireLock')).toBe(true);
    });

    it('can\'t be held against the ship\'s own self', () => {
        const { ship, tactical } = createFight([]);

        expect(tactical.addLock(ship, 1)).toBe(false);
        expect(tactical.lockLevel).toBe(0);
    });

    it('is lost when a different ship is locked', () => {
        const { enemy, addEnemy, tactical, tile, play, load } = createFight(['laserCannon']);
        load('laserCannon', 0);
        const other = addEnemy(6, 0);
        play('acquireLock');
        play('acquireLock');

        expect(tactical.lockTargetId).toBe(enemy.id);

        expect(play('acquireLock', other.id)).toBe(true);

        expect(tactical.lockTargetId).toBe(other.id);
        expect(tactical.lockLevel).toBe(1);
        expect(tile.getEffectLevel('lock')).toBe(1);
    });

    it(`fades a level every ${lockFadeInterval / 1000}s since it was last gained, wherever the locked ship is`, () => {
        // The enemy is dead astern, outside every weapon's arc, which makes no difference.
        const { enemy, tactical, play, load, wait } = createFight(['laserCannon'], -5, 0);
        load('laserCannon', 0);
        play('acquireLock');
        play('acquireLock');

        wait(lockFadeInterval - 100);
        expect(tactical.lockLevel).toBe(2);

        wait(100);
        expect(tactical.lockLevel).toBe(1);
        expect(tactical.lockTargetId).toBe(enemy.id);

        wait(lockFadeInterval);
        expect(tactical.lockLevel).toBe(0);
        expect(tactical.lockTargetId).toBe('');
    });

    it('starts its time over whenever more is gained', () => {
        const { tactical, play, wait } = createFight([]);
        play('acquireLock');
        wait(lockFadeInterval - 100);

        play('acquireLock');
        wait(lockFadeInterval - 1);
        expect(tactical.lockLevel).toBe(2);

        wait(1);
        expect(tactical.lockLevel).toBe(1);
    });

    it('is dropped when the locked ship leaves sensor range', () => {
        const { state, ship, enemy, tactical, tile, play, wait } = createFight([]);
        play('acquireLock');
        play('acquireLock');

        enemy.setMotion(new MotionKeyframe(state.currentTime, 10_000, 0, 0));
        ship.updateKnownObjects(state.currentTime);
        wait(0);

        expect(tactical.lockLevel).toBe(0);
        expect(tactical.lockTargetId).toBe('');
        expect(tile.hasEffect('lock')).toBe(false);
    });

    it('is dropped when the locked ship is destroyed', () => {
        const { enemy, tactical, tile, play, load, wait } = createFight(['laserCannon']);
        load('laserCannon', 0);
        play('acquireLock');
        play('acquireLock');

        enemy.destroy();
        wait(0);

        expect(tactical.lockLevel).toBe(0);
        expect(tactical.lockTargetId).toBe('');
        expect(tile.hasEffect('lock')).toBe(false);
    });

    it('is forgotten when the effect is removed some other way, and at the end of an encounter', () => {
        const { tactical, tile, play } = createFight([]);
        play('acquireLock');

        tile.removeEffect('lock', 'early');
        expect(tactical.lockLevel).toBe(0);
        expect(tactical.lockTargetId).toBe('');

        play('acquireLock');
        tactical.cleanupAfterEncounter();
        expect(tactical.lockLevel).toBe(0);
        expect(tactical.lockTargetId).toBe('');
        expect(tile.hasEffect('lock')).toBe(false);
    });

    it(`adds ${lockAccuracyPerLevel}% accuracy per level to shots at the locked ship, and none to shots at another`, () => {
        const { enemy, addEnemy, tactical, play, load } = createFight(['laserCannon']);
        const other = addEnemy(6, 0);
        const slot = load('laserCannon', 0);
        slot.adjustParameter('accuracy', -50);
        const fire = vi.spyOn(getCardDefinition('laserCannon') as EngineWeaponSlotCardDefinition, 'fire').mockReturnValue(true);

        play('acquireLock');
        play('acquireLock');
        tactical.playWeapon(slot, 'laserCannon', enemy.id);
        tactical.playWeapon(slot, 'laserCannon', other.id);

        expect(fire.mock.calls.map(call => call[4])).toEqual([50 + 2 * lockAccuracyPerLevel, 50]);
        fire.mockRestore();
    });
});

describe('Alpha Strike', () => {
    it('fires every shot each weapon has left at the locked ship, each doing 20% more damage per level of Lock, using each up and spending the Lock', () => {
        const { state, enemy, tactical, tile, play, load } = createFight(['laserCannon', 'laserArray']);
        const cannon = load('laserCannon', 0);
        const laserArray = load('laserArray', 1);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);
        play('acquireLock');
        play('acquireLock');
        play('acquireLock');
        const later = vi.spyOn(state, 'setTimeout').mockReturnValue(null as never);

        expect(play('alphaStrike')).toBe(true);

        // The first from each goes at once, and the rest one after another, just after. They cost 3 and 2, so having 5 power adds 2 and 3.
        expect(damage.mock.calls.map(([hit]) => hit.amount)).toEqual([24 + 2, 19 + 3]);
        expect(later.mock.calls.map(([, delay]) => delay)).toEqual([200, 400, 600, 200]);
        for (const [shoot] of later.mock.calls) {
            shoot();
        }
        expect(damage.mock.calls.map(([hit]) => hit.amount).slice(2)).toEqual([26, 26, 26, 22]);
        expect(cannon.card).toBeNull();
        expect(cannon.charge).toBe(0);
        expect(laserArray.card).toBeNull();
        expect(tactical.deck.map(card => card.type)).toEqual(expect.arrayContaining(['laserCannon', 'laserArray']));
        expect(tactical.lockLevel).toBe(0);
        expect(tactical.lockTargetId).toBe('');
        expect(tile.hasEffect('lock')).toBe(false);
    });

    it('stops partway through if the ship firing it is destroyed', () => {
        const { state, ship, enemy, play, load } = createFight(['laserCannon', 'laserArray']);
        load('laserCannon', 0);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);
        const later = vi.spyOn(state, 'setTimeout').mockReturnValue(null as never);
        play('acquireLock');
        expect(play('alphaStrike')).toBe(true);
        const [[second], ...rest] = later.mock.calls;
        expect(rest).toHaveLength(2);

        second();
        expect(damage).toHaveBeenCalledTimes(2);

        state.remove(ship);
        for (const [shoot] of rest) {
            shoot();
        }
        expect(damage).toHaveBeenCalledTimes(2);
    });

    it('has every weapon fire with the Lock\'s accuracy, and adds Focus Fire\'s bonus to its own', () => {
        const { tactical, play, load } = createFight(['laserCannon', 'laserArray']);
        const cannon = load('laserCannon', 0);
        cannon.adjustParameter('damagePercentPerLock', 15);
        const laserArray = load('laserArray', 1);
        cannon.adjustParameter('accuracy', -50);
        laserArray.adjustParameter('accuracy', -50);
        const cannonShots = vi.spyOn(getCardDefinition('laserCannon') as EngineWeaponSlotCardDefinition, 'fire').mockReturnValue(true);
        const arrayShots = vi.spyOn(getCardDefinition('laserArray') as EngineWeaponSlotCardDefinition, 'fire').mockReturnValue(true);
        play('acquireLock');
        play('acquireLock');

        expect(play('alphaStrike')).toBe(true);

        // 20% and 15% for each of the 2 levels, and 2 and 3 for having 5 power.
        expect(cannonShots.mock.calls[0][3].damage).toBe(26 + 2);
        expect(arrayShots.mock.calls[0][3].damage).toBe(17 + 3);
        expect(cannonShots.mock.calls[0][4]).toBe(50 + 2 * lockAccuracyPerLevel);
        expect(arrayShots.mock.calls[0][4]).toBe(50 + 2 * lockAccuracyPerLevel);
        expect(tactical.lockLevel).toBe(0);
        cannonShots.mockRestore();
        arrayShots.mockRestore();
    });

    it('has shields absorb 15% less of every shot for each level of Lock, but not of any other shot', () => {
        const { state, enemy, tactical, play, load } = createFight(['laserCannon', 'laserArray']);
        const cannon = load('laserCannon', 0);
        load('laserArray', 1);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);
        const later = vi.spyOn(state, 'setTimeout').mockReturnValue(null as never);
        play('acquireLock');
        play('acquireLock');

        expect(tactical.playWeapon(cannon, 'laserCannon', enemy.id)).not.toBeNull();
        expect(damage.mock.calls[0][0].shieldBypassPercent).toBeUndefined();

        expect(play('alphaStrike')).toBe(true);
        for (const [shoot] of later.mock.calls) {
            shoot();
        }

        const volley = damage.mock.calls.slice(1).map(([hit]) => hit.shieldBypassPercent);
        expect(volley).toHaveLength(5);
        expect(volley.every(percent => percent === 30)).toBe(true);
    });

    it('fires the shots that weapons have charge for, though they haven\'t been fully charged', () => {
        const { state, enemy, tactical, play, load } = createFight(['laserCannon', 'fusionTorpedo']);
        // Enough for 2 shots of 4, with a point to spare, and for its only shot.
        const cannon = load('laserCannon', 0, 5);
        const torpedo = load('fusionTorpedo', 1, 3);
        const later = vi.spyOn(state, 'setTimeout').mockReturnValue(null as never);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);
        const torpedoShots = vi.spyOn(getCardDefinition('fusionTorpedo') as EngineWeaponSlotCardDefinition, 'fire').mockReturnValue(true);
        play('acquireLock');

        // Neither can be fired on its own yet.
        expect(tactical.playWeapon(cannon, 'laserCannon', enemy.id)).toBeNull();
        expect(tactical.playWeapon(torpedo, 'fusionTorpedo', enemy.id)).toBeNull();

        expect(play('alphaStrike')).toBe(true);

        expect(damage).toHaveBeenCalledOnce();
        expect(later).toHaveBeenCalledOnce();
        expect(torpedoShots).toHaveBeenCalledOnce();
        expect(cannon.card).toBeNull();
        expect(torpedo.card).toBeNull();
        torpedoShots.mockRestore();
    });

    it('leaves a weapon without charge for a shot to go on charging', () => {
        const { enemy, play, load } = createFight(['laserCannon', 'laserArray']);
        load('laserCannon', 0);
        const laserArray = load('laserArray', 1, 1);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);
        play('acquireLock');

        expect(play('alphaStrike')).toBe(true);

        expect(damage).toHaveBeenCalledOnce();
        expect(laserArray.card?.type).toBe('laserArray');
        expect(laserArray.charge).toBe(1);
        expect(laserArray.canBeCharged()).toBe(true);
    });

    it('can\'t be played without Lock', () => {
        const { enemy, tactical, play, load } = createFight(['laserCannon']);
        const cannon = load('laserCannon', 0);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);

        expect(play('alphaStrike')).toBe(false);

        expect(damage).not.toHaveBeenCalled();
        expect(cannon.card).not.toBeNull();
        expect(tactical.hand.some(card => card.type === 'alphaStrike')).toBe(true);
    });

    it('can\'t be played on a ship other than the locked one', () => {
        const { addEnemy, tactical, play, load } = createFight(['laserCannon']);
        load('laserCannon', 0);
        const other = addEnemy(6, 0);
        play('acquireLock');

        expect(play('alphaStrike', other.id)).toBe(false);
        expect(tactical.lockLevel).toBe(1);
    });

    it('can\'t be played, and keeps its Lock, with no weapon able to fire at the locked ship', () => {
        // The enemy is dead astern.
        const { tactical, play, load } = createFight(['laserCannon'], -5, 0);
        load('laserCannon', 0);
        play('acquireLock');

        expect(play('alphaStrike')).toBe(false);
        expect(tactical.lockLevel).toBe(1);
    });
});

describe('Power Cell', () => {
    it('is only worth its cost of 1 when spent as charge', () => {
        const { tactical, play } = createFight(['photonicCannon', 'powerCell']);
        const slot = tactical.slots[0];
        play('photonicCannon', slot.id);
        const cell = tactical.hand.find(card => card.type === 'powerCell')!;
        expect(cell.getParameter('cost')).toBe(1);

        expect(tactical.chargeWeaponSlot(cell.id, slot.id)).toBe(true);

        expect(slot.charge).toBe(1);
        expect(slot.modified).toBe(false);
        expect(tactical.hand).not.toContain(cell);
    });

    it('played on a weapon, charges it by 3, as its modifier', () => {
        const { play, load } = createFight(['siegeLance']);
        const slot = load('siegeLance', 0, 0);

        expect(play('powerCell', slot.id)).toBe(true);

        expect(slot.charge).toBe(3);
        expect(slot.hasBeenFullyCharged).toBe(false);
        expect(slot.modifierCard).toBe('powerCell');
        expect(play('precisionFocus', slot.id)).toBe(false);
    });

    it('played on a weapon, draws a card, even with a full hand, but not when spent as charge', () => {
        const { ship, tactical, play, spend, load } = createFight(['laserCannon']);
        const first = load('laserCannon', 0, 0);
        const second = load('laserCannon', 1, 0);
        const addToDeck = (cardType: CardType) => {
            const card = new CardState(ship.getCardId(), cardType);
            tactical.deck.unshift(card);
            return card;
        };
        while (tactical.hand.length < tactical.maxHandSize - 1) {
            tactical.addCardToHand(new CardState(ship.getCardId(), 'laserArray'));
        }

        // It's the fifth card in the hand.
        const drawn = addToDeck('highYield');
        expect(play('powerCell', first.id)).toBe(true);
        expect(tactical.hand).toContain(drawn);
        expect(tactical.hand).toHaveLength(tactical.maxHandSize);

        tactical.hand.pop();
        const notDrawn = addToDeck('highYield');
        expect(spend('powerCell', second.id)).toBe(true);
        expect(tactical.hand).not.toContain(notDrawn);
    });

    it('leaves a basic weapon a point short of ready', () => {
        const { play, spend, load } = createFight(['fusionTorpedo']);
        const slot = load('fusionTorpedo', 0, 0);
        play('powerCell', slot.id);
        expect(slot.hasBeenFullyCharged).toBe(false);

        spend('capacitorBypass', slot.id);

        expect(slot.charge).toBe(4);
        expect(slot.hasBeenFullyCharged).toBe(true);
        expect(slot.decay).not.toBeNull();
    });

    it('is refused as a modifier by a weapon that already has charge, like any other', () => {
        const { tactical, play, spend, load } = createFight(['laserCannon']);
        const slot = load('laserCannon', 0, 2);

        expect(play('powerCell', slot.id)).toBe(false);
        expect(slot.modified).toBe(false);
        expect(tactical.hand.some(card => card.type === 'powerCell')).toBe(true);
        expect(spend('powerCell', slot.id)).toBe(true);
        expect(slot.charge).toBe(3);
    });
});

describe('Autocharge', () => {
    it('gives a weapon a point of charge every 4 seconds, as its modifier, until it\'s fully charged', () => {
        const { play, load, wait } = createFight(['laserCannon']);
        const slot = load('laserCannon', 0, 0);

        expect(play('autocharge', slot.id)).toBe(true);
        expect(slot.modifierCard).toBe('autocharge');
        expect(slot.card!.hasTrait('autocharging')).toBe(true);

        wait(3999);
        expect(slot.charge).toBe(0);
        wait(1);
        expect(slot.charge).toBe(1);

        // Seven more, all at once if need be, which fills it.
        wait(4000 * 7);
        expect(slot.charge).toBe(8);
        expect(slot.hasBeenFullyCharged).toBe(true);
        expect(slot.decay).not.toBeNull();

        // Then it decays like any other weapon.
        wait(4000 * 10);
        expect(slot.charge).toBe(7);
    });

    it('adds to charge from cards', () => {
        const { play, spend, load, wait } = createFight(['laserCannon']);
        const slot = load('laserCannon', 0, 0);
        play('autocharge', slot.id);

        expect(spend('overcharge', slot.id)).toBe(true);
        wait(4000 * 4);
        expect(slot.charge).toBe(8);
        expect(slot.hasBeenFullyCharged).toBe(true);
    });

    it('starts again when a weapon is recharged', () => {
        const { play, load, wait } = createFight(['photonicCannon']);
        const slot = load('photonicCannon', 0, 0);
        play('autocharge', slot.id);
        wait(4000 * 9);
        expect(slot.hasBeenFullyCharged).toBe(true);

        for (let shot = 0; shot < 3; shot++) {
            slot.afterFiring(0);
        }
        expect(slot.card?.type).toBe('photonicCannon');
        expect(slot.hasBeenFullyCharged).toBe(false);

        // It starts on tactical's next update.
        wait(0);
        wait(4000);
        expect(slot.charge).toBe(1);
    });

    it('stops when its weapon is ejected', () => {
        const { tactical, play, load, wait } = createFight(['laserCannon', 'fusionTorpedo']);
        const slot = load('laserCannon', 0, 0);
        play('autocharge', slot.id);
        tactical.ejectWeapon(slot.id);
        load('fusionTorpedo', 0, 0);

        wait(4000 * 2);
        expect(slot.charge).toBe(0);
    });
});

describe('Tractor Beam', () => {
    /** A fight in which the enemy has a helm card to fly, both ships' effects can be run on, and the Tractor Beam is loaded into the first slot. */
    function createTow(enemyX = 5) {
        const fight = createFight(['tractorBeam', 'laserArray', 'fusionTorpedo', 'quantumTorpedo'], enemyX, 0);
        const { state, ship, enemy, tactical, play } = fight;
        const shipHelm = ship.engineerState.systems.find(candidate => candidate.system === 'helm')!;
        const enemyHelm = enemy.engineerState.systems.find(candidate => candidate.system === 'helm')!;
        const slot = tactical.slots[0];
        play('tractorBeam', slot.id);

        /** Moves the game clock on, and lets tactical's weapons, both ships' effects, and the enemy's helm catch up. */
        const waitAll = (time: number, step = 250) => {
            for (let elapsed = 0; elapsed < time; elapsed += step) {
                state.currentTime += Math.min(step, time - elapsed);
                tactical.update(state.currentTime);
                ship.engineerState.update(state.currentTime);
                enemy.engineerState.update(state.currentTime);
                enemy.helmState.update(state.currentTime);
            }
        };

        const fire = (targetId = enemy.id) => tactical.playWeapon(slot, 'tractorBeam', targetId) !== null;

        return { ...fight, slot, shipHelm, enemyHelm, waitAll, fire };
    }

    it('is held to the least damage a weapon can do without changing the card itself', () => {
        const { slot } = createTow();

        expect(slot.getParameters().damage).toBe(1);
        expect(cardDefinitions.tractorBeam.parameters.damage).toBe(0);
    });

    const { maxRange, totalCharge, drainPerSecond, targetSlowdown, ownSlowdown } = cardDefinitions.tractorBeam.parameters;
    const holdSeconds = totalCharge / drainPerSecond;

    it('costs 3, and is an energised weapon that loads fully charged', () => {
        expect(cardDefinitions.tractorBeam.parameters.cost).toBe(3);
        expect(cardDefinitions.tractorBeam.traits).toEqual(['energised']);
        expect(holdSeconds).toBe(8);

        const { slot } = createTow();

        expect(slot.card?.type).toBe('tractorBeam');
        expect(slot.charge).toBe(totalCharge);
        expect(slot.hasBeenFullyCharged).toBe(true);
        expect(slot.canBeCharged()).toBe(false);
    });

    it('can\'t be modified', () => {
        const { slot, play } = createTow();

        expect(play('efficiency', slot.id)).toBe(false);
        expect(slot.modified).toBe(false);
    });

    it(`holds a ship within ${maxRange} once fired, slowing its maneuvers by ${targetSlowdown}% and the ship's own by ${ownSlowdown}%, for ${holdSeconds}s from full`, () => {
        const { ship, enemy, slot, shipHelm, enemyHelm, fire, waitAll } = createTow();

        expect(fire()).toBe(true);

        expect(slot.isActive).toBe(true);
        expect(slot.charge).toBe(totalCharge);
        expect(enemyHelm.getEffectLevel('restrained')).toBe(targetSlowdown);
        expect(shipHelm.getEffectLevel('tractorBeamEngaged')).toBe(ownSlowdown);
        expect(enemy.helmState.maneuverSpeedModifier).toBe(-targetSlowdown);
        expect(ship.helmState.maneuverSpeedModifier).toBe(-ownSlowdown);
        // Everyone can see who's being held by whom.
        expect(ship.tractorTargetId).toBe(enemy.id);
        expect(enemy.tractorTargetId).toBe('');

        waitAll(holdSeconds * 1000 - 250);
        expect(slot.isActive).toBe(true);
        expect(enemyHelm.hasEffect('restrained')).toBe(true);

        waitAll(250);
        expect(slot.card).toBeNull();
        expect(enemyHelm.hasEffect('restrained')).toBe(false);
        expect(shipHelm.hasEffect('tractorBeamEngaged')).toBe(false);
        expect(enemy.helmState.maneuverSpeedModifier).toBe(0);
        expect(ship.helmState.maneuverSpeedModifier).toBe(0);
        expect(ship.tractorTargetId).toBe('');
    });

    it('is kept up for longer by every card spent on its meter while it holds, any number of times', () => {
        const { tactical, slot, enemyHelm, fire, waitAll } = createTow();
        fire();

        // Three cards worth 2 + 3 + 4 charge, each spent once there's room for it, keep it up 9s past the 8s it had.
        for (const cardType of ['laserArray', 'fusionTorpedo', 'quantumTorpedo'] as const) {
            const card = tactical.hand.find(candidate => candidate.type === cardType)!;
            waitAll(card.getParameter('cost') * 1000);
            expect(tactical.chargeWeaponSlot(card.id, slot.id)).toBe(true);
            expect(slot.charge).toBe(totalCharge);
        }

        waitAll(holdSeconds * 1000 - 250);
        expect(slot.isActive).toBe(true);
        expect(enemyHelm.hasEffect('restrained')).toBe(true);

        waitAll(250);
        expect(slot.card).toBeNull();
        expect(enemyHelm.hasEffect('restrained')).toBe(false);
    });

    it('lets go, for both ships, when ejected', () => {
        const { ship, enemy, tactical, slot, shipHelm, enemyHelm, fire } = createTow();
        fire();

        expect(tactical.ejectWeapon(slot.id)).toBe(true);

        expect(enemyHelm.hasEffect('restrained')).toBe(false);
        expect(shipHelm.hasEffect('tractorBeamEngaged')).toBe(false);
        expect(enemy.helmState.maneuverSpeedModifier).toBe(0);
        expect(ship.helmState.maneuverSpeedModifier).toBe(0);
    });

    it('cancels the maneuver the target is flying when it takes hold', () => {
        const { state, enemy, fire, waitAll } = createTow();
        const helm = enemy.helmState;
        (helm as { powerLevel: number }).powerLevel = 5;
        const card = new CardState(enemy.getCardId(), 'slowAndSteady');
        helm.addCardToHand(card);
        expect(helm.playCard(card.id, card.type, 'location', '5,20')).not.toBeNull();
        helm.update(state.currentTime);
        expect(helm.activeManeuver).not.toBeNull();

        expect(fire()).toBe(true);
        waitAll(250);

        expect(helm.activeManeuver).toBeNull();
        // Its card goes back to the hand, marked as restrained like the others there.
        expect(helm.hand).toContain(card);
        expect(card.hasTrait('restrained')).toBe(true);
    });

    describe('breaking free', () => {
        /** A held enemy with the given helm power, whose holder has the given tactical power, that then plays a maneuver card. */
        function holdAndManeuver(helmPower: number, tacticalPower: number) {
            const tow = createTow();
            const { state, enemy, tactical, fire, waitAll } = tow;
            fire();
            const helm = enemy.helmState;
            const startManeuver = () => {
                const card = new CardState(enemy.getCardId(), 'slowAndSteady');
                helm.addCardToHand(card);
                expect(helm.playCard(card.id, card.type, 'location', '5,20')).not.toBeNull();
                helm.update(state.currentTime);
                waitAll(250);
            };
            (tactical as { powerLevel: number }).powerLevel = tacticalPower;
            (helm as { powerLevel: number }).powerLevel = helmPower;
            return { ...tow, helm, startManeuver };
        }

        it('marks every card in the held ship\'s helm hand as restrained while it holds, and not after', () => {
            const { enemy, slot, fire, waitAll, tactical } = createTow();
            const helm = enemy.helmState;
            const inHand = new CardState(enemy.getCardId(), 'slowAndSteady');
            helm.addCardToHand(inHand);
            expect(inHand.hasTrait('restrained')).toBe(false);

            fire();
            expect(inHand.hasTrait('restrained')).toBe(true);

            // A card that arrives in the hand while the ship is held is restrained too.
            const drawnWhileHeld = new CardState(enemy.getCardId(), 'pivot');
            helm.addCardToHand(drawnWhileHeld);
            expect(drawnWhileHeld.hasTrait('restrained')).toBe(true);

            tactical.ejectWeapon(slot.id);
            waitAll(250);
            expect(inHand.hasTrait('restrained')).toBe(false);
            expect(drawnWhileHeld.hasTrait('restrained')).toBe(false);
        });

        it('marks the holder\'s own helm cards as nothing', () => {
            const { ship, fire } = createTow();
            const card = new CardState(ship.getCardId(), 'slowAndSteady');
            ship.helmState.addCardToHand(card);

            fire();

            expect(card.hasTrait('restrained')).toBe(false);
        });

        it('lets a held ship that starts a maneuver with more helm power than the tactical power of its holder break the beam', () => {
            const { ship, enemy, slot, shipHelm, enemyHelm, startManeuver } = holdAndManeuver(4, 3);

            startManeuver();

            expect(slot.card).toBeNull();
            expect(enemyHelm.hasEffect('restrained')).toBe(false);
            expect(shipHelm.hasEffect('tractorBeamEngaged')).toBe(false);
            expect(enemy.helmState.hand.some(card => card.hasTrait('restrained'))).toBe(false);
            expect(enemy.helmState.maneuverSpeedModifier).toBe(0);
            expect(ship.helmState.maneuverSpeedModifier).toBe(0);
        });

        it('holds a ship whose helm power is equal to, or lower than, the tactical power of its holder', () => {
            for (const [helmPower, tacticalPower] of [[3, 3], [3, 4]]) {
                const { slot, enemyHelm, startManeuver } = holdAndManeuver(helmPower, tacticalPower);

                startManeuver();

                expect(slot.isActive).toBe(true);
                expect(enemyHelm.hasEffect('restrained')).toBe(true);
            }
        });

        it('counts the Momentum of the held ship on top of its helm power', () => {
            for (const [momentum, breaks] of [[1, false], [2, true]] as const) {
                const { slot, helm, enemyHelm, startManeuver } = holdAndManeuver(3, 4);
                helm.adjustEffectLevel('momentum', momentum);
                expect(helm.momentumLevel).toBe(momentum);

                startManeuver();

                expect(slot.isActive).toBe(!breaks);
                expect(enemyHelm.hasEffect('restrained')).toBe(!breaks);
            }
        });

        it('compares the powers as the maneuver starts, not afterwards', () => {
            const { tactical, enemy, slot, enemyHelm, startManeuver, waitAll } = holdAndManeuver(3, 4);

            startManeuver();
            (tactical as { powerLevel: number }).powerLevel = 1;
            (enemy.helmState as { powerLevel: number }).powerLevel = 5;
            waitAll(1000);

            expect(slot.isActive).toBe(true);
            expect(enemyHelm.hasEffect('restrained')).toBe(true);
        });

        it('is not broken by a maneuver started before the beam took hold', () => {
            const { ship, enemy, tactical, fire, state, waitAll, slot } = createTow();
            (tactical as { powerLevel: number }).powerLevel = 1;
            (enemy.helmState as { powerLevel: number }).powerLevel = 5;
            const card = new CardState(enemy.getCardId(), 'slowAndSteady');
            enemy.helmState.addCardToHand(card);
            enemy.helmState.playCard(card.id, card.type, 'location', '5,20');
            enemy.helmState.update(state.currentTime);

            fire();
            waitAll(250);

            expect(ship.id).not.toBe(enemy.id);
            expect(slot.isActive).toBe(true);
        });
    });

    it('breaks early, for both ships, once the target gets out of range, and the weapon is used up', () => {
        const { state, ship, enemy, slot, shipHelm, enemyHelm, fire, waitAll } = createTow();
        fire();
        waitAll(1000);

        enemy.setMotion(new MotionKeyframe(state.currentTime, maxRange + 1, 0, 0));
        waitAll(250);

        expect(slot.card).toBeNull();
        expect(enemyHelm.hasEffect('restrained')).toBe(false);
        expect(shipHelm.hasEffect('tractorBeamEngaged')).toBe(false);
        expect(enemy.helmState.maneuverSpeedModifier).toBe(0);
        expect(ship.helmState.maneuverSpeedModifier).toBe(0);
    });

    it('can\'t be fired at a ship out of range, staying loaded', () => {
        const { slot, enemyHelm, fire } = createTow(maxRange + 1);

        expect(fire()).toBe(false);
        expect(slot.isActive).toBe(false);
        expect(slot.charge).toBe(totalCharge);
        expect(enemyHelm.hasEffect('restrained')).toBe(false);
    });

    it('stacks with other effects that slow maneuvers, leaving them in place when it breaks', () => {
        const { enemy, slot, enemyHelm, fire, waitAll } = createTow();
        enemyHelm.adjustEffectLevel('gravitonDrag', 40);

        fire();
        expect(enemy.helmState.maneuverSpeedModifier).toBe(-40 - targetSlowdown);

        // The beam's effect being removed some other way ends the weapon too.
        enemyHelm.removeEffect('restrained', 'early');
        expect(enemy.helmState.maneuverSpeedModifier).toBe(-40);
        waitAll(250);
        expect(slot.card).toBeNull();
        expect(enemyHelm.getEffectLevel('gravitonDrag')).toBe(40);
    });

    it('gains Lock on the target, and broadcasts a beam to it once', () => {
        const { state, ship, enemy, tactical, fire } = createTow();
        const broadcast = vi.spyOn(state, 'broadcastWeaponEffect');

        fire();

        expect(tactical.lockTargetId).toBe(enemy.id);
        expect(tactical.lockLevel).toBe(1);
        expect(broadcast).toHaveBeenCalledOnce();
        expect(broadcast).toHaveBeenCalledWith(expect.objectContaining({ type: 'shot', weapon: 'tractorBeam', sourceId: ship.id, targetId: enemy.id }));
    });

    it('is released from one ship when a second Tractor Beam is fired at another, which ends the first', () => {
        const { ship, enemy, addEnemy, tactical, slot, enemyHelm, fire, waitAll, play } = createTow();
        const other = addEnemy(6, 0);
        fire();

        const second = tactical.slots[1];
        play('tractorBeam', second.id);
        expect(tactical.playWeapon(second, 'tractorBeam', other.id)).not.toBeNull();
        waitAll(250);

        expect(slot.card).toBeNull();
        expect(second.isActive).toBe(true);
        expect(enemyHelm.hasEffect('restrained')).toBe(false);
        expect(enemy.helmState.maneuverSpeedModifier).toBe(0);
        expect(other.helmState.maneuverSpeedModifier).toBe(-targetSlowdown);
        expect(ship.tractorTargetId).toBe(other.id);
    });

    it('is loaded by the AI, rated below a weapon that does damage', () => {
        const { ship, enemy, tactical, state } = createFight(['tractorBeam', 'laserCannon']);
        const ctx = { ship, world: state, blackboard: { targetId: enemy.id }, system: tactical, currentTime: state.currentTime } as never;
        const score = (cardType: CardType) => getCardEvaluator(cardType)!(tactical.hand.find(card => card.type === cardType)!, ctx)[0].score;

        expect(score('tractorBeam')).toBeLessThan(score('laserCannon'));
    });
});

describe('Exploit', () => {
    it('adds 6 damage for each negative effect on the system a shot is aimed at, and none to a shot that isn\'t aimed', () => {
        const { enemy, tactical, play, load } = createFight(['laserCannon']);
        // The enemy has its back to the ship, so its engines and sensors can be aimed at (its weapons, at its bow, can't).
        tactical.setSystemSubTargets(enemy.id, ['helm', 'science']);
        const slot = load('laserCannon', 0, 0);
        expect(play('exploit', slot.id)).toBe(true);
        expect(slot.modified).toBe(true);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);
        const enemyHelm = enemy.engineerState.systems.find(tile => tile.system === 'helm')!;
        enemyHelm.addEffect('feedback');
        enemyHelm.addEffect('chronitonSaturation');
        // Not a negative effect, so it doesn't count.
        enemyHelm.addEffect('reducedPower');
        expect(enemyHelm.effects.map(effect => effect.type)).toEqual(['feedback', 'chronitonSaturation', 'reducedPower']);

        tactical.playWeapon(slot, 'laserCannon', `${enemy.id}:helm`);
        tactical.playWeapon(slot, 'laserCannon', `${enemy.id}:science`);
        tactical.playWeapon(slot, 'laserCannon', enemy.id);

        // Each does 2 more for having 5 power.
        expect(damage.mock.calls.map(([hit]) => hit.amount)).toEqual([17 + 6 * 2, 17, 17]);
    });
});

describe('the new tactical cards', () => {
    it('lets the AI build Lock on its target, then fire a volley once two weapons are ready', () => {
        const { state, ship, enemy, tactical, play, load } = createFight(['laserCannon', 'laserArray']);
        const ctx = {
            ship,
            world: state,
            blackboard: { targetId: enemy.id },
            system: tactical,
            currentTime: state.currentTime,
        } as never;
        const evaluate = (cardType: CardType) => getCardEvaluator(cardType)!(new CardState(ship.getCardId(), cardType), ctx);

        expect(evaluate('alphaStrike')).toEqual([]);
        expect(evaluate('acquireLock')).toEqual([expect.objectContaining({ cost: 1, action: expect.objectContaining({ targetType: 'enemy', targetId: enemy.id }) })]);

        play('acquireLock');
        load('laserCannon', 0);
        expect(evaluate('alphaStrike')).toEqual([]);

        // Being part-charged is enough, once it has a shot.
        const laserArray = load('laserArray', 1, 1);
        expect(evaluate('alphaStrike')).toEqual([]);
        laserArray.addCharge(1, state.currentTime);
        expect(evaluate('alphaStrike')).toEqual([expect.objectContaining({ cost: 3, action: expect.objectContaining({ targetType: 'enemy', targetId: enemy.id }) })]);

        tactical.addLock(enemy, maxLock);
        expect(evaluate('acquireLock')).toEqual([]);
    });
});
