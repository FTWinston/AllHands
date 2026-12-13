import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getShotsLeft, getShotsPerLoad } from 'common-data/features/space/utils/weaponShots';
import { getCardSynergy } from 'engine/cards/cardSynergies';
import { getCardDefinition } from 'engine/cards/getEngineCardDefinition';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { chargeDecayInterval } from 'engine/state/systems/tactical/WeaponSlotState';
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

    /** Adds a card of the given type to the hand and spends it on a weapon's charge. Says whether it was taken. */
    const spend = (cardType: CardType, slotId: string) => {
        const card = new CardState(ship.getCardId(), cardType);
        tactical.addCardToHand(card);
        return tactical.chargeWeaponSlot(card.id, slotId);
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

    return { state, ship, enemy, tactical, play, spend, load, fire, wait };
}

describe('shots', () => {
    it.each([
        ['phaserStrip', 4, 2, 2, 12],
        ['phaserCannon', 8, 2, 4, 15],
        ['photonTorpedo', 4, 3, 1, 40],
    ] as const)('%s loads with %i charge, using %i a shot, for %i shots of %i damage', (type, totalCharge, chargePerShot, shots, damage) => {
        const { parameters } = cardDefinitions[type];
        expect(parameters).toMatchObject({ totalCharge, chargePerShot, damage });
        expect(parameters).not.toHaveProperty('shots');
        expect(getShotsPerLoad(parameters)).toBe(shots);
    });

    it('lets a full load fire all its shots, then the weapon is used up', () => {
        const { load, fire, tactical } = createFight();
        const slot = load('phaserCannon');

        for (let shot = 1; shot <= 4; shot++) {
            expect(getShotsLeft(slot.charge, slot.getParameters())).toBe(5 - shot);
            expect(fire()).not.toBeNull();
        }
        expect(tactical.slots[0].card).toBeNull();
    });

    it('uses a weapon up once it\'s short of a shot, losing what charge it has spare', () => {
        const { load, fire, tactical } = createFight();
        // High Yield makes a torpedo 6 charge, at 4 a shot: 1 shot, and 2 spare.
        const slot = load('photonTorpedo', 0, 'highYield');
        expect(slot.charge).toBe(6);

        expect(fire()).not.toBeNull();
        expect(tactical.slots[0].card).toBeNull();
    });

    it('loses a point of charge for each interval a loaded weapon isn\'t fired, so a torpedo can wait for its shot until its spare charge has gone', () => {
        const { load, wait } = createFight();
        expect(chargeDecayInterval).toBe(30000);
        const slot = load('photonTorpedo');

        wait(chargeDecayInterval);
        expect(slot.charge).toBe(3);
        expect(slot.card).not.toBeNull();
        expect(getShotsLeft(slot.charge, slot.getParameters())).toBe(1);

        wait(chargeDecayInterval);
        expect(slot.card).toBeNull();
    });

    it('starts decay over with each shot', () => {
        const { load, fire, wait } = createFight();
        const slot = load('phaserCannon');

        wait(chargeDecayInterval - 1000);
        expect(fire()).not.toBeNull();
        wait(chargeDecayInterval - 1000);
        expect(slot.charge).toBe(6);
        wait(1000);
        expect(slot.charge).toBe(5);
    });
});

describe('the basic modifiers', () => {
    it('High Yield: more damage a shot for a torpedo, a point more charge a shot, and 2 more to load', () => {
        // It still has one shot, with more to spare.
        const torpedo = createFight().load('photonTorpedo', 0, 'highYield');
        expect(torpedo.getParameters()).toMatchObject({ damage: 52, chargePerShot: 4, totalCharge: 6 });
        expect(getShotsPerLoad(torpedo.getParameters())).toBe(1);
    });

    it('High Yield only goes on a torpedo, and Lensing Enhancement only on an energy weapon, though either can be spent as charge on anything', () => {
        const { tactical, play, spend } = createFight();
        const [cannonSlot, torpedoSlot] = tactical.slots;
        expect(play('phaserCannon', cannonSlot.id)).toBe(true);
        expect(play('photonTorpedo', torpedoSlot.id)).toBe(true);

        expect(play('highYield', cannonSlot.id)).toBe(false);
        expect(play('lensingEnhancement', torpedoSlot.id)).toBe(false);
        expect(cannonSlot.modified).toBe(false);
        expect(torpedoSlot.modified).toBe(false);

        expect(spend('highYield', cannonSlot.id)).toBe(true);
        expect(spend('lensingEnhancement', torpedoSlot.id)).toBe(true);
        expect(cannonSlot.charge).toBe(3);
        expect(torpedoSlot.charge).toBe(2);
    });

    it('Precision Focus, Lensing Enhancement and Extended Range change only what they say', () => {
        expect(createFight().load('photonTorpedo', 0, 'precisionFocus').getParameters()).toMatchObject({ accuracy: 30, chargePerShot: 3, totalCharge: 4, damage: 40 });
        expect(createFight().load('phaserCannon', 0, 'lensingEnhancement').getParameters()).toMatchObject({ firingArc: 1.1, chargePerShot: 2, totalCharge: 8 });
        expect(createFight().load('phaserCannon', 0, 'extendedRange').getParameters()).toMatchObject({ maxRange: 15, damage: 15, chargePerShot: 2 });
    });
});

describe('the Gun Line modifiers', () => {
    it('Efficiency: each shot uses a point less charge, so a weapon using 2 a shot fires twice as many', () => {
        const cannon = createFight().load('phaserCannon', 0, 'efficiency');
        expect(cannon.getParameters()).toMatchObject({ chargePerShot: 1, totalCharge: 8 });
        expect(getShotsPerLoad(cannon.getParameters())).toBe(8);

        const torpedo = createFight().load('photonTorpedo', 0, 'efficiency');
        expect(torpedo.getParameters()).toMatchObject({ chargePerShot: 2, totalCharge: 4 });
        expect(getShotsPerLoad(torpedo.getParameters())).toBe(2);

        const strip = createFight().load('phaserStrip', 0, 'efficiency');
        expect(getShotsPerLoad(strip.getParameters())).toBe(4);
    });

    it('Sub-Critical: each shot uses half the charge, rounded up, and does half the damage', () => {
        const cannon = createFight().load('phaserCannon', 0, 'subCritical');
        // Half of 15, rounded.
        expect(cannon.getParameters()).toMatchObject({ chargePerShot: 1, damage: 8, totalCharge: 8 });
        expect(getShotsPerLoad(cannon.getParameters())).toBe(8);

        const torpedo = createFight().load('photonTorpedo', 0, 'subCritical');
        expect(torpedo.getParameters()).toMatchObject({ chargePerShot: 2, damage: 20, totalCharge: 4 });
        expect(getShotsPerLoad(torpedo.getParameters())).toBe(2);
    });

    it('Low Yield: a single quick shot, loading with half (rounded up) the charge of one of the weapon\'s shots, and doing 6 less damage', () => {
        expect(createFight().load('quantumTorpedo', 0, 'lowYield').getParameters()).toMatchObject({ chargePerShot: 4, totalCharge: 4, damage: 54 });
        expect(createFight().load('photonTorpedo', 0, 'lowYield').getParameters()).toMatchObject({ chargePerShot: 2, totalCharge: 2, damage: 34 });
        expect(createFight().load('phaserCannon', 0, 'lowYield').getParameters()).toMatchObject({ chargePerShot: 1, totalCharge: 1, damage: 9 });
    });

    it('Weapon Overcharge: all its shots as one, 25% harder, for a point of damage to tactical as it\'s played', () => {
        const { tactical, load } = createFight();
        const health = tactical.health;
        const cannon = load('phaserCannon', 0, 'weaponOvercharge');

        expect(cannon.getParameters()).toMatchObject({ chargePerShot: 8, totalCharge: 8, damage: 75 });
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
        // Two and a half of a torpedo's 3-charge shots, rounded.
        expect(createFight().load('photonTorpedo', 0, 'fullSpread').getParameters()).toMatchObject({ chargePerShot: 8, totalCharge: 8, damage: 36, accuracy: -15, extraShots: 2 });
    });

    it('Focus Fire: each shot at the locked ship spends all Lock, for 8 more damage a level', () => {
        const { state, ship, enemy, tactical, load, fire } = createFight();
        const slot = load('phaserCannon', 0, 'focusFire');
        expect(slot.modifierCard).toBe('focusFire');

        // With no Lock, it's a plain shot.
        expect(fire()?.damage).toBe(15);

        tactical.addLock(enemy, 3);
        expect(fire()?.damage).toBe(15 + 3 * 8);
        expect(tactical.lockLevel).toBe(0);
        expect(fire()?.damage).toBe(15);

        // Lock built up again is spent on the next shot too.
        tactical.addLock(enemy, 1);
        expect(fire()?.damage).toBe(15 + 8);

        // Lock on another ship isn't spent on a shot at this one.
        const other = new AiShip(state, { ...shipSetup('player', 5, 1), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(other);
        ship.updateKnownObjects(0);
        const reloaded = load('phaserCannon', 1, 'focusFire');
        tactical.addLock(other, 2);
        expect(fire(1)?.damage).toBe(15);
        expect(tactical.lockLevel).toBe(2);
        expect(reloaded.card).not.toBeNull();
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

describe('modifiers', () => {
    it('can only be played on a weapon once', () => {
        const { state, tactical, play } = createFight();
        const slot = tactical.slots[0];
        expect(play('phaserCannon', slot.id)).toBe(true);

        expect(play('precisionFocus', slot.id)).toBe(true);
        expect(play('lensingEnhancement', slot.id)).toBe(false);
        expect(slot.modifierCard).toBe('precisionFocus');

        slot.addCharge(1, state.currentTime);
        expect(play('extendedRange', slot.id)).toBe(false);

        slot.addCharge(slot.getParameter('totalCharge'), state.currentTime);
        expect(play('lensingEnhancement', slot.id)).toBe(false);
    });

    it('never include a card that can only be spent as charge, which can\'t be played on a weapon at all', () => {
        const { tactical, play } = createFight();
        const slot = tactical.slots[0];
        expect(play('phaserCannon', slot.id)).toBe(true);

        for (const type of ['powerCell', 'hotSwap'] as const) {
            expect(cardDefinitions[type]).toMatchObject({ targetType: 'weapon', chargeOnly: true });
            expect(play(type, slot.id)).toBe(false);
        }
        expect(slot.modified).toBe(false);
    });
});

describe('the style weapons', () => {
    it.each([
        ['pulseArray', 'jolting'],
        ['quantumTorpedo', 'phasing'],
        ['siegeLance', 'phasing'],
        ['ionProjector', 'draining'],
        ['scrambler', 'scrambling'],
        ['logicBomb', 'corrupting'],
        ['logicBomb', 'glitching'],
        ['photonicCannon', 'rechargeable'],
        ['disruptorCannon', 'disrupting'],
        ['resonanceCannon', 'resonating'],
        ['antiprotonBeam', 'annihilating'],
        ['tetryonPulse', 'marking'],
        ['gravitonLance', 'ensnaring'],
        ['plasmaTorpedo', 'irradiating'],
        ['viralTorpedo', 'hacking'],
    ] as const)('%s always has %s', (type, trait) => {
        expect(cardDefinitions[type].traits).toContain(trait);
    });

    it('keep a rechargeable weapon that decays short of a shot, so it can be topped up', () => {
        const { state, load, wait } = createFight();
        const slot = load('photonicCannon');
        // Two charge a shot.
        slot.charge = 2;

        wait(slot.decay!.endTime - state.currentTime);

        expect(slot.card).not.toBeNull();
        expect(slot.charge).toBe(1);
        expect(slot.canBeCharged()).toBe(true);
    });

    it('fire with their traits', () => {
        const { load, fire } = createFight();
        load('pulseArray');

        expect(fire()?.traits).toEqual(expect.arrayContaining(['energyWeapon', 'jolting']));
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

    it('make only High Yield and Lensing Enhancement need a particular kind of weapon', () => {
        const required = Object.fromEntries(getShopCardTypes('tactical')
            .map(type => [type, (cardDefinitions[type] as { requiredWeaponTrait?: string }).requiredWeaponTrait])
            .filter(([, trait]) => trait !== undefined));
        expect(required).toEqual({ highYield: 'torpedoWeapon', lensingEnhancement: 'energyWeapon' });
    });

    it('keep the enemy weapons out of the shop, as only enemy ships carry them', () => {
        const enemyWeapons = ['disruptorCannon', 'resonanceCannon', 'antiprotonBeam', 'tetryonPulse', 'gravitonLance', 'plasmaTorpedo', 'viralTorpedo'] as const;
        const shop = getShopCardTypes('tactical');

        for (const type of enemyWeapons) {
            expect(cardDefinitions[type]).toMatchObject({ targetType: 'weapon-slot', enemyOnly: true });
            expect(style(type)).toEqual(['sabotage']);
            expect(shop).not.toContain(type);
        }
    });

    it('keep Flare out of the shop, as only Quiet Running deals it', () => {
        expect(cardDefinitions.flare.encounterOnly).toBe(true);
        expect(getShopCardTypes('tactical')).not.toContain('flare');
    });
});
