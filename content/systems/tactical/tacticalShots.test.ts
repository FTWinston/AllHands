import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { weaponTakesModifier } from 'common-data/features/cards/utils/weaponTakesModifier';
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
import type { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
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
        return fired && call ? { damage: call[3].damage, hackSeconds: call[3].hackSeconds, traits: call[5] } : null;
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
        ['laserArray', 4, 2, 2, 12],
        ['laserCannon', 8, 2, 4, 15],
        ['fusionTorpedo', 4, 3, 1, 40],
        ['pulseArray', 6, 1, 6, 7],
        ['photonicCannon', 9, 3, 3, 25],
        ['ionProjector', 6, 3, 2, 12],
        ['quantumTorpedo', 6, 5, 1, 50],
        ['siegeLance', 12, 10, 1, 90],
    ] as const)('%s loads with %i charge, using %i a shot, for %i shots of %i damage', (type, totalCharge, chargePerShot, shots, damage) => {
        const { parameters } = cardDefinitions[type];
        expect(parameters).toMatchObject({ totalCharge, chargePerShot, damage });
        expect(parameters).not.toHaveProperty('shots');
        expect(getShotsPerLoad(parameters)).toBe(shots);
    });

    it('lets a full load fire all its shots, then the weapon is used up', () => {
        const { load, fire, tactical } = createFight();
        const slot = load('laserCannon');

        for (let shot = 1; shot <= 4; shot++) {
            expect(getShotsLeft(slot.charge, slot.getParameters())).toBe(5 - shot);
            expect(fire()).not.toBeNull();
        }
        expect(tactical.slots[0].card).toBeNull();
    });

    it('uses a weapon up once it\'s short of a shot, losing what charge it has spare', () => {
        const { load, fire, tactical } = createFight();
        // 4 charge, at 3 a shot: 1 shot, and 1 spare.
        const slot = load('fusionTorpedo');
        expect(slot.charge).toBe(4);

        expect(fire()).not.toBeNull();
        expect(tactical.slots[0].card).toBeNull();
    });

    it('loses a point of charge for each interval a loaded weapon isn\'t fired, so a torpedo can wait for its shot until its spare charge has gone', () => {
        const { load, wait } = createFight();
        expect(chargeDecayInterval).toBe(30000);
        const slot = load('fusionTorpedo');

        wait(chargeDecayInterval);
        expect(slot.charge).toBe(3);
        expect(slot.card).not.toBeNull();
        expect(getShotsLeft(slot.charge, slot.getParameters())).toBe(1);

        wait(chargeDecayInterval);
        expect(slot.card).toBeNull();
    });

    it('starts decay over with each shot', () => {
        const { load, fire, wait } = createFight();
        const slot = load('laserCannon');

        wait(chargeDecayInterval - 1000);
        expect(fire()).not.toBeNull();
        wait(chargeDecayInterval - 1000);
        expect(slot.charge).toBe(6);
        wait(1000);
        expect(slot.charge).toBe(5);
    });
});

describe('the basic modifiers', () => {
    it.each([['fusionTorpedo', 52], ['quantumTorpedo', 65], ['logicBomb', 26]] as const)('High Yield: 30%% more damage for a %s, to %i', (torpedo, damage) => {
        expect(createFight().load(torpedo, 0, 'highYield').getParameter('damage')).toBe(damage);
    });

    it('High Yield: takes no more charge', () => {
        const torpedo = createFight().load('fusionTorpedo', 0, 'highYield');
        expect(torpedo.getParameters()).toMatchObject({ damage: 52, chargePerShot: 3, totalCharge: 4 });
        expect(getShotsPerLoad(torpedo.getParameters())).toBe(1);
    });

    it('High Yield and Proximity Fuse only go on a torpedo, and Dynamic Lensing only on an energy weapon, though any of them can be spent as charge on anything', () => {
        const { tactical, play, spend } = createFight();
        const [cannonSlot, torpedoSlot] = tactical.slots;
        expect(play('laserCannon', cannonSlot.id)).toBe(true);
        expect(play('fusionTorpedo', torpedoSlot.id)).toBe(true);

        expect(play('highYield', cannonSlot.id)).toBe(false);
        expect(play('proximityFuse', cannonSlot.id)).toBe(false);
        expect(play('dynamicLensing', torpedoSlot.id)).toBe(false);
        expect(cannonSlot.modified).toBe(false);
        expect(torpedoSlot.modified).toBe(false);

        expect(spend('highYield', cannonSlot.id)).toBe(true);
        expect(spend('dynamicLensing', torpedoSlot.id)).toBe(true);
        expect(cannonSlot.charge).toBe(2);
        expect(spend('proximityFuse', cannonSlot.id)).toBe(true);
        expect(cannonSlot.charge).toBe(5);
        expect(torpedoSlot.charge).toBe(2);
    });

    it('Precision Focus, Dynamic Lensing and Extended Range change only what they say', () => {
        expect(createFight().load('fusionTorpedo', 0, 'precisionFocus').getParameters()).toMatchObject({ accuracy: 30, chargePerShot: 3, totalCharge: 4, damage: 40 });
        expect(createFight().load('laserCannon', 0, 'dynamicLensing').getParameters()).toMatchObject({ chargePerShot: 2, totalCharge: 8 });
        expect(createFight().load('laserCannon', 0, 'dynamicLensing').getParameter('firingArc')).toBeCloseTo(0.6 + 0.7);
        expect(createFight().load('laserCannon', 0, 'extendedRange').getParameters()).toMatchObject({ maxRange: 15, damage: 15, chargePerShot: 2 });
    });
});

describe('the Gun Line modifiers', () => {
    it('Efficiency: each shot uses a point less charge, so a weapon using 2 a shot fires twice as many, each 25% weaker', () => {
        const cannon = createFight().load('laserCannon', 0, 'efficiency');
        expect(cannon.getParameters()).toMatchObject({ chargePerShot: 1, totalCharge: 8, damage: 11 });
        expect(getShotsPerLoad(cannon.getParameters())).toBe(8);

        const torpedo = createFight().load('fusionTorpedo', 0, 'efficiency');
        expect(torpedo.getParameters()).toMatchObject({ chargePerShot: 2, totalCharge: 4, damage: 30 });
        expect(getShotsPerLoad(torpedo.getParameters())).toBe(2);

        const laserArray = createFight().load('laserArray', 0, 'efficiency');
        expect(getShotsPerLoad(laserArray.getParameters())).toBe(4);
    });

    it('Efficiency: is refused by a weapon that already uses 1 charge a shot, as it would only do less damage', () => {
        const { tactical, play } = createFight();
        const slot = tactical.slots[0];
        play('pulseArray', slot.id);

        expect(play('efficiency', slot.id)).toBe(false);
        expect(slot.modified).toBe(false);
        expect(slot.getParameters()).toMatchObject({ chargePerShot: 1, damage: 7 });
    });

    it('Capacitor Bypass: the weapon can fire once it has charge for a shot, and keep charging, but each early shot comes off its total', () => {
        const { tactical, play, spend, fire } = createFight();
        const slot = tactical.slots[0];
        play('laserCannon', slot.id);
        expect(play('capacitorBypass', slot.id)).toBe(true);
        expect(slot.getParameters()).toMatchObject({ chargePerShot: 2, damage: 15, totalCharge: 8 });

        // Not enough for a shot, then enough for two with some to spare, which can still be added to.
        expect(spend('telemetryRound', slot.id)).toBe(true);
        expect(fire()).toBeNull();
        expect(spend('precisionFocus', slot.id)).toBe(true);
        expect(spend('telemetryRound', slot.id)).toBe(true);
        expect(slot.charge).toBe(5);
        expect(slot.hasBeenFullyCharged).toBe(false);
        expect(slot.decay).toBeNull();

        expect(fire()?.damage).toBe(15);
        expect(slot.charge).toBe(3);
        expect(slot.getParameter('totalCharge')).toBe(6);
        expect(slot.expendedCharge).toBe(2);
        expect(slot.hasBeenFullyCharged).toBe(false);
        expect(slot.decay).toBeNull();

        // Charging the rest of what's left of its total loads it, and it decays from then on, as usual.
        expect(spend('precisionFocus', slot.id)).toBe(true);
        expect(slot.charge).toBe(6);
        expect(slot.hasBeenFullyCharged).toBe(true);
        expect(slot.decay).not.toBeNull();
        expect(spend('telemetryRound', slot.id)).toBe(false);

        // Three more shots: four in all, as without it.
        for (let shot = 0; shot < 3; shot++) {
            expect(fire()).not.toBeNull();
        }
        expect(slot.card).toBeNull();
    });

    it('Capacitor Bypass: firing early whenever it can still gives a load\'s shots, and no more', () => {
        const { tactical, play, spend, fire } = createFight();
        const slot = tactical.slots[0];
        play('laserCannon', slot.id);
        play('capacitorBypass', slot.id);

        for (let shot = 0; shot < 3; shot++) {
            expect(spend('telemetryRound', slot.id)).toBe(true);
            expect(spend('telemetryRound', slot.id)).toBe(true);
            expect(fire()).not.toBeNull();
        }
        expect(slot.getParameter('totalCharge')).toBe(2);
        expect(slot.card).not.toBeNull();

        expect(spend('telemetryRound', slot.id)).toBe(true);
        expect(spend('telemetryRound', slot.id)).toBe(true);
        expect(fire()).not.toBeNull();
        expect(slot.card).toBeNull();
    });

    it('Capacitor Bypass: a Siege Lance fired early has no shot left in its load', () => {
        const { tactical, play } = createFight();
        const slot = tactical.slots[0];
        play('siegeLance', slot.id);
        play('capacitorBypass', slot.id);
        slot.addCharge(10, 0);

        expect(slot.afterFiring(0)).toBe(true);
        expect(slot.card).toBeNull();
    });

    it('Capacitor Bypass: a reloaded weapon gets back the charge it had fired early', () => {
        const { tactical, play, fire } = createFight();
        const slot = tactical.slots[0];
        play('laserCannon', slot.id);
        play('capacitorBypass', slot.id);
        slot.card!.addTrait('reloadable', ExtraTraitType.Normal);
        for (let shot = 0; shot < 4; shot++) {
            slot.addCharge(2, 0);
            expect(fire()).not.toBeNull();
        }

        expect(slot.card?.type).toBe('laserCannon');
        expect(slot.getParameter('totalCharge')).toBe(8);
        expect(slot.expendedCharge).toBe(0);
    });

    it('Capacitor Bypass: a weapon fired when fully charged works as usual', () => {
        const { load, fire } = createFight();
        const early = load('laserCannon', 0, 'capacitorBypass');
        expect(fire(0)).not.toBeNull();
        expect(early.charge).toBe(6);
    });

    it('Reload: once used up, the weapon can be charged again, along with any charge it had spare, but only once', () => {
        const { tactical, load, spend, fire } = createFight();
        const slot = load('fusionTorpedo', 0, 'reload');
        const weapon = slot.card!;

        expect(fire()).not.toBeNull();
        expect(slot.card).toBe(weapon);
        expect(slot.charge).toBe(1);
        expect(slot.hasBeenFullyCharged).toBe(false);
        expect(slot.decay).toBeNull();
        expect(weapon.hasTrait('reloadable')).toBe(false);
        expect(slot.canBeModified()).toBe(false);
        expect(fire()).toBeNull();

        expect(spend('precisionFocus', slot.id)).toBe(true);
        expect(slot.hasBeenFullyCharged).toBe(true);
        expect(fire()).not.toBeNull();
        expect(slot.card).toBeNull();
        expect(tactical.deck.includes(weapon)).toBe(true);
    });

    it('Photonic Cannon: can be charged a second time once it\'s used up, but not a third, and has no use for Reload', () => {
        const { tactical, play, spend, fire } = createFight();
        const slot = tactical.slots[0];
        play('photonicCannon', slot.id);
        expect(play('reload', slot.id)).toBe(false);
        slot.addCharge(slot.getParameter('totalCharge'), 0);

        for (let shot = 0; shot < 3; shot++) {
            expect(fire()).not.toBeNull();
        }
        expect(slot.card?.type).toBe('photonicCannon');
        expect(slot.hasBeenFullyCharged).toBe(false);
        // Its own trait stays on its card, but it's been used.
        expect(spend('overcharge', slot.id)).toBe(true);
        expect(spend('overcharge', slot.id)).toBe(true);
        expect(spend('telemetryRound', slot.id)).toBe(true);
        expect(slot.hasBeenFullyCharged).toBe(true);

        for (let shot = 0; shot < 3; shot++) {
            expect(fire()).not.toBeNull();
        }
        expect(slot.card).toBeNull();
    });

    it('Reload: lets a weapon be charged again after decaying, or being emptied by an Alpha Strike, too', () => {
        const decaying = createFight();
        const laserArray = decaying.load('laserArray', 0, 'reload');
        laserArray.charge = 2;
        decaying.wait(chargeDecayInterval);
        expect(laserArray.card).not.toBeNull();
        expect(laserArray.charge).toBe(1);
        expect(laserArray.canBeCharged()).toBe(true);
        decaying.wait(chargeDecayInterval * 2);
        expect(laserArray.charge).toBe(1);

        const { enemy, tactical, load } = createFight();
        const cannon = load('laserCannon', 0, 'reload');
        tactical.addLock(enemy, 1);
        expect(tactical.fireVolley(5)).toBe(1);
        expect(cannon.card).not.toBeNull();
        expect(cannon.charge).toBe(0);
        expect(cannon.canBeCharged()).toBe(true);
    });

    it.each([['fusionTorpedo', 30], ['quantumTorpedo', 38], ['logicBomb', 15]] as const)('Low Yield: readies a %s at once, for a single shot of %i damage', (torpedo, damage) => {
        const { tactical, play, fire } = createFight();
        const slot = tactical.slots[0];
        play(torpedo, slot.id);
        expect(play('lowYield', slot.id)).toBe(true);

        expect(slot.getParameters()).toMatchObject({ chargePerShot: 1, totalCharge: 1, damage });
        expect(slot.charge).toBe(1);
        expect(fire()).toMatchObject({ damage });
        expect(slot.card).toBeNull();
    });

    it('Low Yield: leaves no charge to spare, so the torpedo is lost if it isn\'t fired', () => {
        const { tactical, play, wait } = createFight();
        const slot = tactical.slots[0];
        play('fusionTorpedo', slot.id);
        play('lowYield', slot.id);

        wait(chargeDecayInterval - 1);
        expect(slot.card).not.toBeNull();
        wait(1);
        expect(slot.card).toBeNull();
    });

    it('Overcharge: all its shots as one, 25% harder', () => {
        const cannon = createFight().load('laserCannon', 0, 'overcharge');
        expect(cannon.getParameters()).toMatchObject({ chargePerShot: 8, totalCharge: 8, damage: 75 });
    });

    // A Photonic Cannon is rechargeable, so could otherwise stay in its slot.
    it.each(['laserCannon', 'photonicCannon'] as const)('Overcharge: damages its own card and the weapon\'s once it\'s fired, and no others, on a %s', (weaponType) => {
        const { state, ship, tactical, fire } = createFight();
        const [weapon, modifier, other] = ([weaponType, 'overcharge', 'extendedRange'] as const).map((type) => {
            const card = new CardState(ship.getCardId(), type);
            tactical.addDeckCard(card);
            tactical.drawFromBottom();
            return card;
        });
        const { health } = tactical;
        const slot = tactical.slots[0];
        expect(tactical.playCard(weapon.id, weaponType, 'weapon-slot', slot.id)).not.toBeNull();
        expect(tactical.playCard(modifier.id, 'overcharge', 'weapon', slot.id)).not.toBeNull();
        slot.addCharge(slot.getParameter('totalCharge'), state.currentTime);
        expect(tactical.health).toBe(health);

        expect(fire()?.damage).toBeGreaterThan(0);

        expect(tactical.health).toBe(health - 2);
        expect(weapon.isDamaged).toBe(true);
        expect(modifier.isDamaged).toBe(true);
        expect(other.isDamaged).toBe(false);
        expect(slot.card).toBeNull();
    });

    it('Ionic Surge: the weapon fires Overloading', () => {
        const { load, fire } = createFight();
        load('laserCannon', 0, 'ionicSurge');

        expect(fire()?.traits).toEqual(expect.arrayContaining(['overloading']));
    });
});

describe('the Alpha Strike modifiers', () => {
    it('Full Spread: one volley of three shots, each weaker and less accurate, loading with two and a half shots\' worth of charge', () => {
        // Two and a half of a torpedo's 3-charge shots, rounded.
        expect(createFight().load('fusionTorpedo', 0, 'fullSpread').getParameters()).toMatchObject({ chargePerShot: 8, totalCharge: 8, damage: 36, accuracy: -15, extraShots: 2 });
        // 10% weaker, which leaves a light weapon's shots worth firing.
        expect(createFight().load('pulseArray', 0, 'fullSpread').getParameter('damage')).toBe(6);
    });

    it('Focus Fire: each shot at the locked ship spends all Lock, for 8 more damage a level', () => {
        const { state, ship, enemy, tactical, load, fire } = createFight();
        const slot = load('laserCannon', 0, 'focusFire');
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
        const reloaded = load('laserCannon', 1, 'focusFire');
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

        // The last time is just as the painting ends, and no more is gained once it's over.
        wait(paintTargetInterval);
        expect(tactical.lockLevel).toBe(3);
        expect(tactical.hasEffect('paintingTarget')).toBe(false);
        wait(paintTargetInterval);
        expect(tactical.lockLevel).toBe(3);
    });
});

describe('the Saboteur cards', () => {
    it('Cripple: a shot aimed at a system hacks it for 4s for each negative effect on it, and not otherwise', () => {
        const { enemy, tactical, load, fire } = createFight();
        tactical.setSystemSubTargets(enemy.id, ['helm', 'science']);
        load('laserCannon', 0, 'cripple');
        const helm = enemy.engineerState.systems.find(tile => tile.system === 'helm')!;

        expect(fire(0, 'helm')?.traits).not.toContain('hacking');

        helm.addEffect('feedback');
        const once = fire(0, 'helm');
        expect(once?.traits).toContain('hacking');
        expect(once?.hackSeconds).toBe(4);

        helm.addEffect('chronitonSaturation');
        expect(fire(0, 'helm')?.hackSeconds).toBe(8);
        // An unaimed shot never knows where it will land.
        expect(fire(0)?.traits).not.toContain('hacking');
    });

    it('Disabling Shot and Telemetry Round give the weapon Hacking and Telemetry', () => {
        const disabling = createFight();
        disabling.load('laserCannon', 0, 'disablingShot');
        expect(disabling.fire()?.traits).toContain('hacking');

        const telemetry = createFight();
        telemetry.load('laserCannon', 0, 'telemetryRound');
        expect(telemetry.fire()?.traits).toContain('telemetry');
    });
});

describe('modifiers', () => {
    it('can only be played on a weapon once', () => {
        const { state, tactical, play } = createFight();
        const slot = tactical.slots[0];
        expect(play('laserCannon', slot.id)).toBe(true);

        expect(play('precisionFocus', slot.id)).toBe(true);
        expect(play('dynamicLensing', slot.id)).toBe(false);
        expect(slot.modifierCard).toBe('precisionFocus');

        slot.addCharge(1, state.currentTime);
        expect(play('extendedRange', slot.id)).toBe(false);

        slot.addCharge(slot.getParameter('totalCharge'), state.currentTime);
        expect(play('dynamicLensing', slot.id)).toBe(false);
    });

    it('can each be played on exactly the weapons their definitions say, as that\'s all the phone has to go by', () => {
        const { tactical, play } = createFight();
        const slot = tactical.slots[0];
        const definitions = Object.entries(cardDefinitions) as [CardType, CardDefinition][];

        for (const [weapon, { targetType, traits = [], parameters }] of definitions) {
            if (targetType !== 'weapon-slot') {
                continue;
            }

            for (const [modifier, definition] of definitions) {
                if (definition.targetType !== 'weapon') {
                    continue;
                }

                expect(play(weapon, slot.id)).toBe(true);
                // An energised weapon comes in charged, so takes no modifier.
                const takesIt = !traits.includes('energised') && weaponTakesModifier(definition, { hasTrait: trait => traits.includes(trait), parameters });
                expect(play(modifier, slot.id), `${modifier} on ${weapon}`).toBe(takesIt);
                tactical.ejectWeapon(slot.id);
            }
        }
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
        ['photonicCannon', 'reloadable'],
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
        // Three charge a shot.
        slot.charge = 3;

        wait(slot.decay!.endTime - state.currentTime);

        expect(slot.card).not.toBeNull();
        expect(slot.charge).toBe(2);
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
        for (const type of ['laserArray', 'laserCannon', 'fusionTorpedo', 'highYield', 'precisionFocus', 'dynamicLensing', 'extendedRange', 'proximityFuse'] as const) {
            expect(style(type)).toEqual([]);
        }
    });

    it('tag Gun Line with weapon charge, Alpha Strike with Lock, and Saboteur with sabotage', () => {
        for (const type of ['efficiency', 'capacitorBypass', 'lowYield', 'powerCell', 'autocharge', 'reload', 'steadyFire', 'ionicSurge', 'overcharge', 'pulseArray', 'photonicCannon'] as const) {
            expect(style(type)).toEqual(['weaponCharge']);
        }
        for (const type of ['acquireLock', 'holdFire', 'paintTarget', 'focusFire', 'alphaStrike', 'fullSpread', 'phaseShift', 'quantumTorpedo', 'siegeLance'] as const) {
            expect(style(type)).toEqual(['lock']);
        }
        for (const type of ['ionProjector', 'scrambler', 'logicBomb', 'plasmaWarhead', 'telemetryRound', 'disablingShot', 'exploit', 'cripple'] as const) {
            expect(style(type)).toEqual(['sabotage']);
        }
    });

    it('make only some modifiers need a particular kind of weapon', () => {
        const required = Object.fromEntries(getShopCardTypes('tactical')
            .map(type => [type, (cardDefinitions[type] as { requiredWeaponTrait?: string }).requiredWeaponTrait])
            .filter(([, trait]) => trait !== undefined));
        expect(required).toEqual({
            highYield: 'torpedoWeapon', proximityFuse: 'torpedoWeapon', plasmaWarhead: 'torpedoWeapon', lowYield: 'torpedoWeapon',
            dynamicLensing: 'energyWeapon', capacitorBypass: 'energyWeapon',
        });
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
