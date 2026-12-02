import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getChargePerShot, getShotsLeft } from 'common-data/features/space/utils/weaponShots';
import { getCardSynergy } from 'engine/cards/cardSynergies';
import { getCardDefinition } from 'engine/cards/getEngineCardDefinition';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { setupGameRoom, shipSetup } from 'engine/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { paintTargetDuration, paintTargetInterval } from './effects/tacticalEffects.shared';
import type { EngineWeaponSlotCardDefinition } from 'engine/cards/EngineCardDefinition';

const rooms = setupGameRoom();

/** A ship with two weapon slots and full tactical power, and an enemy dead ahead and in range for it to shoot at. */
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

    /** Adds a card of the given type to the hand and plays it. Says whether it was played. */
    const play = (cardType: CardType, targetId = '') => {
        const card = new CardState(ship.getCardId(), cardType);
        tactical.addCardToHand(card);
        const played = tactical.playCard(card.id, cardType, cardDefinitions[cardType].targetType, targetId) !== null;
        if (!played) {
            tactical.removeCard(card.id);
        }
        return played;
    };

    /** Loads a weapon into a slot, with a modifier played on it first if one's given, then all the charge it can hold. */
    const load = (cardType: CardType, slotIndex = 0, modifier?: CardType) => {
        const slot = tactical.slots[slotIndex];
        play(cardType, slot.id);
        if (modifier) {
            expect(play(modifier, slot.id)).toBe(true);
        }
        slot.addCharge(slot.getParameter('totalCharge'), state.currentTime);
        return slot;
    };

    /** Fires the weapon in a slot at the enemy, aimed at a system if one's given, and returns what it fired with: its parameters and traits. */
    const fire = (slotIndex = 0, system?: string) => {
        const slot = tactical.slots[slotIndex];
        const cardType = slot.card!.type;
        const fireSpy = vi.spyOn(getCardDefinition(cardType) as EngineWeaponSlotCardDefinition, 'fire').mockReturnValue(true);
        const fired = tactical.playWeapon(slot, cardType as never, system ? `${enemy.id}:${system}` : enemy.id) !== null;
        const call = fireSpy.mock.calls[0];
        fireSpy.mockRestore();
        return fired && call ? { damage: call[3].damage, traits: call[5] } : null;
    };

    /** Moves the game clock on, and has the systems catch up with it. */
    const wait = (duration: number) => {
        state.currentTime += duration;
        ship.engineerState.update(state.currentTime);
        tactical.update(state.currentTime);
    };

    return { state, ship, enemy, tactical, play, load, fire, wait };
}

describe('shots', () => {
    it.each([
        ['phaserStrip', 6, 2, 10],
        ['phaserCannon', 8, 4, 20],
        ['photonTorpedo', 4, 1, 40],
    ] as const)('%s loads with %i charge for %i shots of %i damage', (type, totalCharge, shots, damage) => {
        expect(cardDefinitions[type].parameters).toMatchObject({ totalCharge, shots, damage });
        expect(cardDefinitions[type].parameters).not.toHaveProperty('chargePerUse');
    });

    it('lets a full load fire exactly its shots, then the weapon is used up', () => {
        const { load, fire, tactical } = createFight();
        const slot = load('phaserCannon');

        for (let shot = 1; shot <= 4; shot++) {
            expect(getShotsLeft(slot.charge, slot.getParameters())).toBe(5 - shot);
            expect(fire()).not.toBeNull();
        }
        expect(tactical.slots[0].card).toBeNull();
    });
});

describe('the basic modifiers, on any weapon', () => {
    it('High Yield: more damage a shot, one shot fewer (at least one), and more charge to load', () => {
        const cannon = createFight().load('phaserCannon', 0, 'highYield');
        expect(cannon.getParameters()).toMatchObject({ damage: 32, shots: 3, totalCharge: 10 });

        const torpedo = createFight().load('photonTorpedo', 0, 'highYield');
        expect(torpedo.getParameters()).toMatchObject({ damage: 52, shots: 1, totalCharge: 6 });
    });

    it('Precision Focus, Lensing Enhancement and Extended Range change only what they say', () => {
        expect(createFight().load('photonTorpedo', 0, 'precisionFocus').getParameters()).toMatchObject({ accuracy: 20, shots: 1, totalCharge: 4, damage: 40 });
        expect(createFight().load('photonTorpedo', 0, 'lensingEnhancement').getParameters()).toMatchObject({ firingArc: 1, shots: 1, totalCharge: 4 });
        expect(createFight().load('phaserCannon', 0, 'extendedRange').getParameters()).toMatchObject({ maxRange: 15, damage: 20, shots: 4 });
    });
});

describe('the Gun Line modifiers', () => {
    it('Efficiency: one more shot from the same charge', () => {
        const cannon = createFight().load('phaserCannon', 0, 'efficiency');
        expect(cannon.getParameters()).toMatchObject({ shots: 5, totalCharge: 8 });
        expect(getChargePerShot(cannon.getParameters())).toBeCloseTo(8 / 5);

        expect(createFight().load('photonTorpedo', 0, 'efficiency').getParameters()).toMatchObject({ shots: 2, totalCharge: 4 });
    });

    it('Sub-Critical: twice the shots, each doing half the damage', () => {
        expect(createFight().load('phaserCannon', 0, 'subCritical').getParameters()).toMatchObject({ shots: 8, damage: 10, totalCharge: 8 });
    });

    it('Low Yield: a single quick shot, loading with 2 less charge than one of the weapon\'s shots, and doing 6 less damage', () => {
        expect(createFight().load('photonTorpedo', 0, 'lowYield').getParameters()).toMatchObject({ shots: 1, totalCharge: 2, damage: 34 });
        expect(createFight().load('phaserCannon', 0, 'lowYield').getParameters()).toMatchObject({ shots: 1, totalCharge: 1, damage: 14 });
    });

    it('Weapon Overcharge: all its shots as one, 25% harder, for a point of damage to tactical as it\'s played', () => {
        const { tactical, load } = createFight();
        const health = tactical.health;
        const cannon = load('phaserCannon', 0, 'weaponOvercharge');

        expect(cannon.getParameters()).toMatchObject({ shots: 1, totalCharge: 8, damage: 100 });
        expect(tactical.health).toBe(health - 1);
    });

    it('Ionic Surge: the weapon fires Overloading', () => {
        const { load, fire } = createFight();
        load('phaserCannon', 0, 'ionicSurge');

        expect(fire()?.traits).toEqual(expect.arrayContaining(['overloading']));
    });
});

describe('the Alpha Strike modifiers', () => {
    it('Full Spread: one volley of three shots, each weaker and less accurate, loading with two and a half shots\' worth of charge', () => {
        expect(createFight().load('photonTorpedo', 0, 'fullSpread').getParameters()).toMatchObject({ shots: 1, totalCharge: 10, damage: 36, accuracy: -15, extraShots: 2 });
    });

    it('Focus Fire: spends all Lock on the weapon\'s next shot, 8 more damage a level, and needs some Lock', () => {
        const { enemy, tactical, play, load, fire } = createFight();
        const slot = load('phaserCannon');
        expect(play('focusFire', slot.id)).toBe(false);

        tactical.addLock(enemy, 3);
        expect(play('focusFire', slot.id)).toBe(true);
        expect(tactical.lockLevel).toBe(0);
        // It's instant, so the weapon can still take a modifier.
        expect(slot.modified).toBe(false);

        expect(fire()?.damage).toBe(20 + 3 * 8);
        expect(fire()?.damage).toBe(20);
    });

    it('Paint Target: Lock on the ship every few seconds that helm holds steady, for a while', () => {
        const { ship, enemy, tactical, play, wait } = createFight();
        expect(paintTargetInterval).toBe(3000);
        expect(paintTargetDuration).toBe(12000);

        expect(play('paintTarget', enemy.id)).toBe(true);
        wait(paintTargetInterval);
        expect(tactical.lockLevel).toBe(0);

        ship.helmState.flyingSteadyPlatform = true;
        wait(paintTargetInterval);
        expect(tactical.lockLevel).toBe(1);
        expect(tactical.lockTargetId).toBe(enemy.id);
        wait(paintTargetInterval);
        expect(tactical.lockLevel).toBe(2);

        // Lock fades on its own, but no more is gained once the painting's over.
        wait(paintTargetDuration);
        const level = tactical.lockLevel;
        wait(paintTargetInterval);
        expect(tactical.lockLevel).toBeLessThanOrEqual(level);
    });
});

describe('the Saboteur cards', () => {
    it('Cripple: a shot aimed at a system with two or more negative effects hacks it, and not otherwise', () => {
        const { enemy, tactical, load, fire } = createFight();
        tactical.setSystemSubTargets(enemy.id, ['helm', 'science']);
        load('phaserCannon', 0, 'cripple');
        const helm = enemy.engineerState.systems.find(tile => tile.system === 'helm')!;

        helm.addEffect('feedback');
        expect(fire(0, 'helm')?.traits).not.toContain('hacking');

        helm.addEffect('chronitonSaturation');
        expect(fire(0, 'helm')?.traits).toContain('hacking');
        // An unaimed shot never knows where it will land.
        expect(fire(0)?.traits).not.toContain('hacking');
    });

    it('Disabling Shot and Telemetry Round give the weapon Hacking and Telemetry', () => {
        const disabling = createFight();
        disabling.load('phaserCannon', 0, 'disablingShot');
        expect(disabling.fire()?.traits).toContain('hacking');

        const telemetry = createFight();
        telemetry.load('phaserCannon', 0, 'telemetryRound');
        expect(telemetry.fire()?.traits).toContain('telemetry');
    });
});

describe('the style weapons', () => {
    it.each([
        ['pulseArray', 'suppressing'],
        ['quantumTorpedo', 'phasing'],
        ['siegeLance', 'phasing'],
        ['ionProjector', 'sapping'],
        ['scrambler', 'scrambling'],
        ['logicBomb', 'corrupting'],
        ['logicBomb', 'glitching'],
        ['photonicCannon', 'rechargeable'],
    ] as const)('%s always has %s', (type, trait) => {
        expect(cardDefinitions[type].traits).toContain(trait);
    });

    it('keep a rechargeable weapon that decays short of a shot, so it can be topped up', () => {
        const { state, load, wait } = createFight();
        const slot = load('photonicCannon');
        // Two charge a shot.
        slot.charge = 2.5;

        wait(slot.decay!.endTime - state.currentTime);

        expect(slot.card).not.toBeNull();
        expect(slot.charge).toBeCloseTo(1.5);
        expect(slot.canBeCharged()).toBe(true);
    });

    it('fire with their traits', () => {
        const { load, fire } = createFight();
        load('pulseArray');

        expect(fire()?.traits).toEqual(expect.arrayContaining(['energyWeapon', 'suppressing']));
    });
});

describe('the tactical styles', () => {
    const style = (type: CardType) => {
        const { provides = [], wants = [] } = getCardSynergy(type);
        return [...provides, ...wants];
    };

    it('leave the starter weapons and stat modifiers to no style', () => {
        for (const type of ['phaserStrip', 'phaserCannon', 'photonTorpedo', 'highYield', 'precisionFocus', 'lensingEnhancement', 'extendedRange', 'proximityFuse'] as const) {
            expect(style(type)).toEqual([]);
        }
    });

    it('tag Gun Line with weapon charge, Alpha Strike with Lock, and Saboteur with sabotage', () => {
        for (const type of ['efficiency', 'subCritical', 'lowYield', 'powerCell', 'hotSwap', 'rechargeable', 'steadyFire', 'ionicSurge', 'weaponOvercharge', 'pulseArray', 'photonicCannon'] as const) {
            expect(style(type)).toEqual(['weaponCharge']);
        }
        for (const type of ['acquireLock', 'holdFire', 'paintTarget', 'focusFire', 'alphaStrike', 'fullSpread', 'phaseShift', 'quantumTorpedo', 'siegeLance'] as const) {
            expect(style(type)).toEqual(['lock']);
        }
        for (const type of ['ionProjector', 'scrambler', 'logicBomb', 'plasmaWarhead', 'telemetryRound', 'disablingShot', 'exploit', 'cripple'] as const) {
            expect(style(type)).toEqual(['sabotage']);
        }
    });

    it('make no modifier need a particular kind of weapon', () => {
        for (const type of getShopCardTypes('tactical')) {
            expect(cardDefinitions[type]).not.toHaveProperty('requiredWeaponTrait');
        }
    });

    it('keep Flare out of the shop, as only Quiet Running deals it', () => {
        expect(cardDefinitions.flare.encounterOnly).toBe(true);
        expect(getShopCardTypes('tactical')).not.toContain('flare');
    });
});
