import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getSideAspect } from 'common-data/features/ships/types/SystemSide';
import { FiringState } from 'common-data/features/space/types/FiringState';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getFiringState } from 'common-data/features/space/utils/getFiringState';
import { subTargetFacingArc, vulnerabilityFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import { getChargePerShot, getShotsLeft } from 'common-data/features/space/utils/weaponShots';
import { AiShip } from 'src/state/AiShip';
import { CardState } from 'src/state/CardState';
import { MotionKeyframe } from 'src/state/MotionKeyframe';
import { shipSetup, setupGameRoom } from 'src/testUtils';
import { describe, it, expect, vi } from 'vitest';
import { chargeDecayInterval } from './WeaponSlotState';

const rooms = setupGameRoom();

function createTactical(tacticalCards: string[]) {
    const state = rooms.createState();
    state.initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');
    const setup = { ...shipSetup('raiders'), goal: { type: 'search-and-destroy' as const }, skill: 1 };
    setup.tactical = { ...setup.tactical, numSlots: 2, cards: tacticalCards as never, initialHandSize: tacticalCards.length };
    const ship = new AiShip(state, setup);
    state.add(ship);

    const tactical = ship.tacticalState;
    (tactical as { powerLevel: number }).powerLevel = 5;
    return { state, ship, tactical };
}

type Tactical = ReturnType<typeof createTactical>['tactical'];

function loadWeapon(tactical: Tactical, cardType = 'laserCannon', slotIndex = 0) {
    const weaponCard = tactical.hand.find(card => card.type === cardType)!;
    const slot = tactical.slots[slotIndex];
    tactical.playCard(weaponCard.id, cardType as never, 'weapon-slot', slot.id);
    return slot;
}

function handCard(tactical: Tactical, cardType: string) {
    return tactical.hand.find(card => card.type === cardType)!;
}

describe('TacticalState.armSlot', () => {
    it('puts a fully charged weapon in the first empty slot, or the one asked for, without adding to the deck', () => {
        const { tactical } = createTactical(['laserCannon', 'fullSpread']);
        const cards = [...tactical.hand, ...tactical.deck];

        expect(tactical.armSlot('laserArray', tactical.slots[1].id)).toBe(true);
        expect(tactical.armSlot('laserCannon')).toBe(true);

        expect(tactical.slots.map(slot => slot.card?.type)).toEqual(['laserCannon', 'laserArray']);
        for (const slot of tactical.slots) {
            expect(slot.charge).toBe(slot.getParameter('totalCharge'));
            expect(slot.isLoaded).toBe(true);
        }

        for (const slot of tactical.slots) {
            tactical.ejectWeapon(slot.id);
        }
        expect([...tactical.hand, ...tactical.deck]).toEqual(cards);
    });

    it('does nothing if the slot is taken, or there isn\'t one, or the card isn\'t a weapon', () => {
        const { tactical } = createTactical(['laserCannon']);
        expect(tactical.armSlot('fullSpread')).toBe(false);
        expect(tactical.slots.map(slot => slot.card)).toEqual([null, null]);

        tactical.armSlot('laserCannon');
        const [slot] = tactical.slots;
        const { card } = slot;
        expect(tactical.armSlot('laserArray', slot.id)).toBe(false);
        expect(slot.card).toBe(card);

        expect(tactical.armSlot('laserArray')).toBe(true);
        expect(tactical.armSlot('laserArray')).toBe(false);
    });

    it('leaves the weapon losing charge, until it\'s gone', () => {
        const { state, tactical } = createTactical(['laserCannon']);
        tactical.armSlot('laserCannon');
        const [slot] = tactical.slots;
        const { charge } = slot;

        tactical.update(state.currentTime + chargeDecayInterval);
        expect(slot.charge).toBe(charge - 1);

        tactical.update(state.currentTime + chargeDecayInterval * charge);
        expect(slot.card).toBeNull();
    });
});

describe('TacticalState weapon slot charging', () => {
    it('charges a slot by the cost of a spent weapon card', () => {
        const { tactical } = createTactical(['laserCannon', 'fullSpread']);
        const slot = loadWeapon(tactical);
        const card = handCard(tactical, 'fullSpread');

        expect(tactical.chargeWeaponSlot(card.id, slot.id)).toBe(true);

        expect(slot.charge).toBe(card.getParameter('cost'));
        expect(tactical.hand.some(c => c.id === card.id)).toBe(false);
        expect(slot.modified).toBe(false);
    });

    it('refuses to spend a card that does not target a weapon or weapon slot', () => {
        const { tactical } = createTactical(['laserCannon', 'acquireLock']);
        const slot = loadWeapon(tactical);

        expect(tactical.chargeWeaponSlot(handCard(tactical, 'acquireLock').id, slot.id)).toBe(false);
        expect(slot.charge).toBe(0);
    });

    it('refuses to charge an empty slot', () => {
        const { tactical } = createTactical(['lowYield']);

        expect(tactical.chargeWeaponSlot(tactical.hand[0].id, tactical.slots[0].id)).toBe(false);
    });

    it('refuses a card the system lacks the power to play', () => {
        const { tactical } = createTactical(['laserCannon', 'overcharge']);
        const slot = loadWeapon(tactical);
        (tactical as { powerLevel: number }).powerLevel = 1;

        expect(tactical.chargeWeaponSlot(handCard(tactical, 'overcharge').id, slot.id)).toBe(false);
    });

    it('refuses to spend a card that has become priority', () => {
        const { tactical } = createTactical(['laserCannon', 'precisionFocus']);
        const slot = loadWeapon(tactical);
        const card = handCard(tactical, 'precisionFocus');
        card.addTrait('priority', ExtraTraitType.Normal);

        expect(tactical.chargeWeaponSlot(card.id, slot.id)).toBe(false);
        expect(slot.charge).toBe(0);
        expect(tactical.hand.includes(card)).toBe(true);

        // It can still be played.
        expect(tactical.playCard(card.id, 'precisionFocus', 'weapon', slot.id)).not.toBeNull();
    });

    it('spends an expendable card, which is then gone', () => {
        const { tactical } = createTactical(['laserCannon', 'precisionFocus']);
        const slot = loadWeapon(tactical);
        const card = handCard(tactical, 'precisionFocus');
        card.addTrait('expendable', ExtraTraitType.Normal);

        expect(tactical.chargeWeaponSlot(card.id, slot.id)).toBe(true);
        expect(slot.charge).toBe(card.getParameter('cost'));
        expect([...tactical.hand, ...tactical.deck].includes(card)).toBe(false);
    });

    it('takes a modifier that needs a trait the weapon has only gained', () => {
        const { tactical } = createTactical(['laserCannon', 'highYield']);
        const slot = loadWeapon(tactical);
        const card = handCard(tactical, 'highYield');
        expect(tactical.playCard(card.id, 'highYield', 'weapon', slot.id)).toBeNull();

        slot.card!.addTrait('torpedoWeapon', ExtraTraitType.Normal);
        expect(tactical.playCard(card.id, 'highYield', 'weapon', slot.id)).not.toBeNull();
    });

    it('does not decay or allow firing until the weapon is fully charged', () => {
        const { state, tactical } = createTactical(['laserCannon', 'lowYield']);
        const slot = loadWeapon(tactical);
        tactical.chargeWeaponSlot(handCard(tactical, 'lowYield').id, slot.id);

        expect(slot.hasBeenFullyCharged).toBe(false);
        expect(slot.decay).toBeNull();

        state.currentTime = 1_000_000;
        tactical.update(state.currentTime);
        expect(slot.charge).toBe(1);

        const solution = { range: 1, relativeBearing: 0, targetAspect: 0 };
        expect(getFiringState(solution, slot.hasBeenFullyCharged, 10, slot.getParameters())).toBe(FiringState.NotCharged);
        expect(getFiringState(solution, true, 10, slot.getParameters())).toBe(FiringState.CanFire);
    });

    it('caps charge at the total, then starts decay', () => {
        const { tactical } = createTactical(['laserCannon', 'overcharge']);
        const slot = loadWeapon(tactical);
        slot.charge = slot.getParameter('totalCharge') - 1;

        expect(tactical.chargeWeaponSlot(handCard(tactical, 'overcharge').id, slot.id)).toBe(true);

        expect(slot.charge).toBe(slot.getParameter('totalCharge'));
        expect(slot.hasBeenFullyCharged).toBe(true);
        expect(slot.decay).not.toBeNull();
    });

    it('refuses further charging of a fully charged weapon without the rechargeable trait', () => {
        const { tactical } = createTactical(['laserCannon', 'lowYield']);
        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        slot.charge = 3;

        expect(tactical.chargeWeaponSlot(handCard(tactical, 'lowYield').id, slot.id)).toBe(false);
        expect(slot.charge).toBe(3);
    });

    it('lets a rechargeable weapon go on being charged after it has been full, any number of times, keeping the trait', () => {
        const { tactical } = createTactical(['laserCannon', 'lowYield', 'highYield', 'overcharge']);
        const slot = loadWeapon(tactical);
        slot.card!.addTrait('rechargeable', ExtraTraitType.Normal);
        const totalCharge = slot.getParameter('totalCharge');
        slot.addCharge(totalCharge, 0);
        slot.charge = totalCharge - 5;

        expect(tactical.chargeWeaponSlot(handCard(tactical, 'lowYield').id, slot.id)).toBe(true);
        expect(slot.charge).toBe(totalCharge - 4);
        expect(slot.card!.hasTrait('rechargeable')).toBe(true);

        expect(tactical.chargeWeaponSlot(handCard(tactical, 'highYield').id, slot.id)).toBe(true);
        expect(slot.charge).toBe(totalCharge - 2);

        // Full again, so there's no room for more until it loses some.
        expect(tactical.chargeWeaponSlot(handCard(tactical, 'overcharge').id, slot.id)).toBe(true);
        expect(slot.charge).toBe(totalCharge);
        expect(slot.canBeCharged()).toBe(false);
    });

    it('lets a modifier card add its trait to the weapon', () => {
        const { tactical } = createTactical(['laserCannon', 'reload']);
        const slot = loadWeapon(tactical);
        const card = handCard(tactical, 'reload');

        expect(tactical.playCard(card.id, 'reload', 'weapon', slot.id)).not.toBeNull();

        expect(slot.modified).toBe(true);
        expect(slot.card!.hasTrait('reloadable')).toBe(true);
    });

    it('does not let a modifier card charge a slot when played on it', () => {
        const { tactical } = createTactical(['fusionTorpedo', 'highYield']);
        const slot = loadWeapon(tactical, 'fusionTorpedo');

        tactical.playCard(handCard(tactical, 'highYield').id, 'highYield', 'weapon', slot.id);

        expect(slot.modified).toBe(true);
        expect(slot.modifierCard).toBe('highYield');
        expect(slot.charge).toBe(0);
    });

    it("consumes one shot's share of the charge when firing and keeps the weapon while shots remain", () => {
        const { tactical } = createTactical(['laserCannon']);
        const slot = loadWeapon(tactical);
        // Eight charge for four shots.
        expect(getChargePerShot(slot.getParameters())).toBe(2);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        slot.charge = 4;

        expect(slot.afterFiring(0)).toBe(false);
        expect(slot.charge).toBe(2);
        expect(slot.card).not.toBeNull();

        expect(slot.afterFiring(0)).toBe(true);
        expect(slot.card).toBeNull();
    });

    it('leaves any charge short of another shot spare, and is used up once it can\'t fire another', () => {
        const { tactical } = createTactical(['laserCannon']);
        const slot = loadWeapon(tactical);
        // Two shots from eight charge, at three a shot, with two to spare.
        slot.adjustParameter('chargePerShot', 1);
        slot.addCharge(slot.getParameter('totalCharge'), 0);

        expect(slot.afterFiring(0)).toBe(false);
        expect(slot.charge).toBe(5);
        expect(slot.afterFiring(0)).toBe(true);
        expect(slot.card).toBeNull();
    });

    it('discards the weapon, resetting the slot, when firing uses up its charge', () => {
        const { tactical } = createTactical(['laserCannon']);
        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        slot.modified = true;
        slot.modifierCard = 'lowYield';
        slot.charge = slot.getParameter('chargePerUse');

        expect(slot.afterFiring(0)).toBe(true);
        expect(slot.card).toBeNull();
        expect(slot.modified).toBe(false);
        expect(slot.modifierCard).toBeNull();
        expect(slot.hasBeenFullyCharged).toBe(false);
    });

    it('discards the weapon when its charge decays to nothing', () => {
        const { state, tactical } = createTactical(['laserCannon']);
        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        slot.charge = 1;

        state.currentTime = slot.decay!.endTime + 1;
        tactical.update(state.currentTime);

        expect(slot.card).toBeNull();
        expect(slot.charge).toBe(0);
    });

    it('ejects a weapon to the end of the deck, losing its charge and modifier', () => {
        const { tactical } = createTactical(['laserCannon', 'precisionFocus']);
        const slot = loadWeapon(tactical);
        const weapon = slot.card!;
        tactical.playCard(handCard(tactical, 'precisionFocus').id, 'precisionFocus', 'weapon', slot.id);
        slot.addCharge(slot.getParameter('totalCharge'), 0);

        expect(tactical.ejectWeapon(slot.id)).toBe(true);

        expect(slot.card).toBeNull();
        expect(slot.charge).toBe(0);
        expect(slot.modified).toBe(false);
        expect(slot.modifierCard).toBeNull();
        expect(slot.modifiers.size).toBe(0);
        expect(slot.hasBeenFullyCharged).toBe(false);
        expect(slot.decay).toBeNull();
        expect(tactical.deck.at(-1)).toBe(weapon);
        expect(tactical.hand.includes(weapon)).toBe(false);
    });

    it('strips traits a modifier added when ejecting a weapon', () => {
        const { tactical } = createTactical(['laserCannon', 'reload']);
        const slot = loadWeapon(tactical);
        const weapon = slot.card!;
        tactical.playCard(handCard(tactical, 'reload').id, 'reload', 'weapon', slot.id);

        tactical.ejectWeapon(slot.id);

        expect(weapon.hasTrait('reloadable')).toBe(false);
    });

    it('lets a new weapon be loaded into an ejected slot', () => {
        const { tactical } = createTactical(['laserCannon', 'fusionTorpedo']);
        const slot = loadWeapon(tactical);

        tactical.ejectWeapon(slot.id);
        loadWeapon(tactical, 'fusionTorpedo');

        expect(slot.card?.type).toBe('fusionTorpedo');
    });

    it.each(['slot1', 'nonexistent'])('refuses to eject from %s when it holds no weapon', (slotId) => {
        const { tactical } = createTactical(['laserCannon']);
        const deckSize = tactical.deck.length;

        expect(tactical.ejectWeapon(slotId)).toBe(false);
        expect(tactical.deck.length).toBe(deckSize);
    });

    it('clears slot modifiers at the end of an encounter', () => {
        const { tactical } = createTactical(['laserCannon', 'precisionFocus']);
        const slot = loadWeapon(tactical);
        tactical.playCard(handCard(tactical, 'precisionFocus').id, 'precisionFocus', 'weapon', slot.id);

        tactical.cleanupAfterEncounter();

        expect(slot.card).toBeNull();
        expect(slot.modifiers.size).toBe(0);
    });

    it("keeps a weapon that still has a shot's charge after decaying", () => {
        const { state, tactical } = createTactical(['laserCannon']);
        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        slot.charge = 3;

        state.currentTime = slot.decay!.endTime + 1;
        tactical.update(state.currentTime);

        expect(slot.card).not.toBeNull();
        expect(slot.charge).toBe(2);
    });

    it("discards a weapon once decay leaves it short of a shot, as what's left could never be fired", () => {
        const { state, tactical } = createTactical(['laserCannon']);
        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        slot.charge = 2;
        expect(getShotsLeft(slot.charge, slot.getParameters())).toBe(1);

        state.currentTime = slot.decay!.endTime + 1;
        tactical.update(state.currentTime);
        expect(slot.card).toBeNull();
    });
});

describe('TacticalState sending weapon slots to clients', () => {
    /** Load a weapon into the first slot, eject it, and draw it back into the hand. */
    async function weaponBackInHandAfterSlot1() {
        const { tactical } = createTactical(['laserCannon', 'fusionTorpedo']);
        const room = await rooms.connectClient();
        const weapon = loadWeapon(tactical).card!;
        room.broadcastPatch();
        tactical.ejectWeapon('slot1');
        room.broadcastPatch();
        tactical.drawFromBottom();
        expect(tactical.hand).toContain(weapon);
        room.broadcastPatch();
        return { tactical, room };
    }

    it('can send state after a weapon that was in one slot is loaded into another', async () => {
        const { tactical, room } = await weaponBackInHandAfterSlot1();

        loadWeapon(tactical, 'laserCannon', 1);

        expect(tactical.slots[1].card?.type).toBe('laserCannon');
        expect(() => room.broadcastPatch()).not.toThrow();
    });

    it('can send state when an encounter ends with a once-slotted weapon back in the hand', async () => {
        const { tactical, room } = await weaponBackInHandAfterSlot1();

        tactical.cleanupAfterEncounter();

        expect(() => room.broadcastPatch()).not.toThrow();
    });
});

describe('TacticalState firing', () => {
    it.each([
        ['at a system', 'tactical'],
        ['at nothing in particular', undefined],
    ] as const)('fires every shot of a multi-shot weapon aimed %s', (_, aim) => {
        const { state, ship, tactical } = createTactical(['laserCannon']);
        // Dead ahead, and in range, facing the ship, so its weapons (at its bow) aren't on its far side.
        const enemy = new AiShip(state, { ...shipSetup('player', 5, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        enemy.setMotion(new MotionKeyframe(0, 5, 0, Math.PI));
        state.add(enemy);
        ship.updateKnownObjects(0);
        tactical.setSystemSubTargets(enemy.id, ['tactical', 'helm']);

        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        slot.adjustParameter('extraShots', 2);

        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);
        const setTimeout = vi.spyOn(state, 'setTimeout');

        expect(tactical.playWeapon(slot, 'laserCannon', aim ? `${enemy.id}:${aim}` : enemy.id)).not.toBeNull();
        for (const [fireExtraShot] of setTimeout.mock.calls) {
            fireExtraShot();
        }

        expect(damage).toHaveBeenCalledTimes(3);
        for (const [hit] of damage.mock.calls) {
            expect(hit.targetSystem).toBe(aim);
            expect(hit.sourceId).toBe(ship.id);
        }
    });

    it('only fires a loaded weapon as what it is, whatever the client says it\'s playing', () => {
        const { state, ship, tactical } = createTactical(['laserCannon']);
        const enemy = new AiShip(state, { ...shipSetup('player', 5, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(enemy);
        ship.updateKnownObjects(0);
        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        const { charge } = slot;
        const cardId = slot.card!.id;

        for (const wrongType of ['fusionTorpedo', 'lowYield', 'nonsense' as CardType] as const) {
            expect(tactical.playCard(cardId, wrongType, 'enemy', enemy.id)).toBeNull();
        }
        expect(slot.charge).toBe(charge);

        expect(tactical.playCard(cardId, 'laserCannon', 'enemy', enemy.id)).not.toBeNull();
        expect(slot.charge).toBeLessThan(charge);
    });

    it('can\'t fire a weapon that\'s loaded and charged once tactical is put out, and can again once it\'s repaired', () => {
        const { state, ship, tactical } = createTactical(['laserCannon', 'laserArray']);
        const enemy = new AiShip(state, { ...shipSetup('player', 5, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(enemy);
        ship.updateKnownObjects(0);

        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);

        // Damaged, but not out: the weapon in the slot is the last card to go.
        tactical.adjustHealth(-1);
        expect(tactical.health).toBeGreaterThan(0);
        expect(tactical.playWeapon(slot, 'laserCannon', enemy.id)).not.toBeNull();
        expect(damage).toHaveBeenCalledTimes(1);

        // Out: the weapon was the last card damaged, and that took it out of its slot.
        tactical.adjustHealth(-tactical.health);
        expect(tactical.health).toBe(0);
        expect(slot.card).toBeNull();
        expect(tactical.playWeapon(slot, 'laserCannon', enemy.id)).toBeNull();
        expect(damage).toHaveBeenCalledTimes(1);
    });

    it('takes a weapon that\'s damaged out of its slot, losing its charge and modifier, as if it were ejected', () => {
        const { tactical } = createTactical(['fusionTorpedo', 'lowYield']);
        const slot = loadWeapon(tactical, 'fusionTorpedo');
        const weapon = slot.card!;
        tactical.playCard(handCard(tactical, 'lowYield').id, 'lowYield', 'weapon', slot.id);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        expect(slot.modifierCard).toBe('lowYield');

        tactical.adjustHealth(-tactical.health);

        expect(weapon.isDamaged).toBe(true);
        expect(slot.card).toBeNull();
        expect(slot.charge).toBe(0);
        expect(slot.modifierCard).toBeNull();
        expect(slot.modifiers.size).toBe(0);
        expect(tactical.deck).toContain(weapon);

        // Repaired, it's in the deck, to be drawn and loaded again.
        tactical.adjustHealth(tactical.maxHealth);
        expect(weapon.isDamaged).toBe(false);
        expect(slot.card).toBeNull();
    });

    it('still won\'t fire a weapon left in its slot once tactical is out, as one that\'s expendable is never damaged', () => {
        const { state, ship, tactical } = createTactical(['laserArray']);
        const enemy = new AiShip(state, { ...shipSetup('player', 5, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(enemy);
        ship.updateKnownObjects(0);
        tactical.addCardToHand(CardState.createExpendable('laserCannon', 900));
        const slot = loadWeapon(tactical);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        const damage = vi.spyOn(enemy, 'damage').mockReturnValue(0);

        tactical.adjustHealth(-tactical.health);
        expect(slot.card?.type).toBe('laserCannon');
        expect(tactical.playWeapon(slot, 'laserCannon', enemy.id)).toBeNull();

        tactical.adjustHealth(1);
        expect(tactical.playWeapon(slot, 'laserCannon', enemy.id)).not.toBeNull();
        expect(damage).toHaveBeenCalledTimes(1);
    });
});

describe('TacticalState energised weapons', () => {
    it('loads an energised weapon fully charged, decaying as any fully charged weapon does', () => {
        const { tactical } = createTactical(['laserCannon']);
        handCard(tactical, 'laserCannon').addTrait('energised', ExtraTraitType.Normal);

        const slot = loadWeapon(tactical);

        expect(slot.charge).toBe(slot.getParameter('totalCharge'));
        expect(slot.hasBeenFullyCharged).toBe(true);
        expect(slot.decay).not.toBeNull();
        expect(slot.canBeCharged()).toBe(false);
    });

    it('won\'t take a modifier, but can still be charged if it\'s rechargeable', () => {
        const { tactical } = createTactical(['laserCannon', 'precisionFocus', 'extendedRange']);
        handCard(tactical, 'laserCannon').addTrait('energised', ExtraTraitType.Normal);
        const slot = loadWeapon(tactical);
        expect(slot.canBeModified()).toBe(false);

        expect(tactical.playCard(handCard(tactical, 'precisionFocus').id, 'precisionFocus', 'weapon', slot.id)).toBeNull();
        expect(slot.modified).toBe(false);

        // It came in full, so there's no room to charge it.
        expect(tactical.chargeWeaponSlot(handCard(tactical, 'extendedRange').id, slot.id)).toBe(false);
        slot.charge -= 2;
        slot.card!.addTrait('rechargeable', ExtraTraitType.Normal);
        expect(tactical.chargeWeaponSlot(handCard(tactical, 'extendedRange').id, slot.id)).toBe(true);
        expect(slot.charge).toBe(slot.getParameter('totalCharge'));
        expect(slot.modified).toBe(false);
    });
});

describe('TacticalState weapons that drain once fired', () => {
    /** A charged laser cannon given a drain, and an enemy dead ahead and in range to fire it at. */
    function createDrainingWeapon(drainPerSecond = 2) {
        const fight = createTactical(['laserCannon', 'laserArray', 'lowYield', 'highYield']);
        const { state, ship, tactical } = fight;
        const enemy = new AiShip(state, { ...shipSetup('player', 5, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(enemy);
        ship.updateKnownObjects(0);

        const slot = loadWeapon(tactical);
        slot.adjustParameter('drainPerSecond', drainPerSecond);
        slot.addCharge(slot.getParameter('totalCharge'), 0);
        vi.spyOn(enemy, 'damage').mockReturnValue(0);

        const wait = (duration: number) => {
            state.currentTime += duration;
            tactical.update(state.currentTime);
        };

        return { ...fight, enemy, slot, wait };
    }

    it('stays active on its target once fired, spending no use\'s charge, and can\'t be fired again while active', () => {
        const { tactical, enemy, slot } = createDrainingWeapon();
        const totalCharge = slot.getParameter('totalCharge');

        expect(tactical.playWeapon(slot, 'laserCannon', enemy.id)).not.toBeNull();

        expect(slot.isActive).toBe(true);
        expect(slot.activeTargetId).toBe(enemy.id);
        expect(slot.charge).toBe(totalCharge);
        expect(tactical.playWeapon(slot, 'laserCannon', enemy.id)).toBeNull();
    });

    it('drains its drainPerSecond in charge each second, and is used up at 0', () => {
        const { tactical, enemy, slot, wait } = createDrainingWeapon(2);
        const weapon = slot.card!;
        const totalCharge = slot.getParameter('totalCharge');
        tactical.playWeapon(slot, 'laserCannon', enemy.id);

        wait(1000);
        expect(slot.charge).toBe(totalCharge - 2);

        wait((totalCharge - 2) / 2 * 1000 - 1);
        expect(slot.card).toBe(weapon);

        wait(1);
        expect(slot.card).toBeNull();
        expect(slot.isActive).toBe(false);
        expect(tactical.deck.at(-1)).toBe(weapon);
    });

    it('can be charged again and again while active, if it\'s rechargeable, and not otherwise', () => {
        const { tactical, enemy, slot, wait } = createDrainingWeapon(2);
        tactical.playWeapon(slot, 'laserCannon', enemy.id);
        wait(1500);
        expect(slot.canBeCharged()).toBe(false);

        slot.card!.addTrait('rechargeable', ExtraTraitType.Normal);
        expect(tactical.chargeWeaponSlot(handCard(tactical, 'lowYield').id, slot.id)).toBe(true);
        expect(tactical.chargeWeaponSlot(handCard(tactical, 'highYield').id, slot.id)).toBe(true);
        expect(slot.isActive).toBe(true);
        expect(slot.charge).toBe(slot.getParameter('totalCharge'));
    });

    it('ends once its target is out of range or gone, or when ejected, discarding the weapon', () => {
        const { tactical, enemy, slot, wait } = createDrainingWeapon();
        tactical.playWeapon(slot, 'laserCannon', enemy.id);
        enemy.destroy();
        wait(1);
        expect(slot.card).toBeNull();

        const other = createDrainingWeapon();
        other.tactical.playWeapon(other.slot, 'laserCannon', other.enemy.id);
        other.enemy.setMotion(new MotionKeyframe(other.state.currentTime, other.slot.getParameter('maxRange') + 1, 0, 0));
        other.wait(1);
        expect(other.slot.card).toBeNull();

        const ejected = createDrainingWeapon();
        ejected.tactical.playWeapon(ejected.slot, 'laserCannon', ejected.enemy.id);
        expect(ejected.tactical.ejectWeapon(ejected.slot.id)).toBe(true);
        expect(ejected.slot.isActive).toBe(false);
    });

    it('stays active outside its firing arc, as long as its target is in range', () => {
        const { state, tactical, enemy, slot, wait } = createDrainingWeapon();
        tactical.playWeapon(slot, 'laserCannon', enemy.id);
        enemy.setMotion(new MotionKeyframe(state.currentTime, -5, 0, 0));
        wait(1);
        expect(slot.isActive).toBe(true);
    });

    it('isn\'t part of a volley', () => {
        const { tactical, enemy, slot } = createDrainingWeapon();
        tactical.addLock(enemy, 1);

        expect(tactical.fireVolley(5)).toBe(0);
        expect(slot.isActive).toBe(false);
        expect(slot.card).not.toBeNull();
    });
});

describe('TacticalState helm influence', () => {
    it('tells the client how the helm is changing the weapons accuracy, and nothing while it is not', () => {
        const { ship, tactical } = createTactical(['laserCannon']);
        tactical.update(0);
        expect(tactical.helmAccuracy).toBe(0);

        ship.helmState.adjustEffectLevel('holdingSteady', 20);
        tactical.update(100);
        expect(tactical.helmAccuracy).toBe(20);

        ship.helmState.removeEffect('holdingSteady', 'expired');
        ship.helmState.adjustEffectLevel('jinking', 25);
        tactical.update(200);
        expect(tactical.helmAccuracy).toBe(-25);

        ship.helmState.removeEffect('jinking', 'expired');
        tactical.update(300);
        expect(tactical.helmAccuracy).toBe(0);
    });

    it('tells the client the power an Attack Run adds', () => {
        const { tactical } = createTactical(['laserCannon']);
        tactical.update(0);
        expect(tactical.helmAttackRunPower).toBe(0);

        tactical.adjustEffectLevel('attackRun', 1);
        tactical.update(100);
        expect(tactical.helmAttackRunPower).toBe(1);

        tactical.removeEffect('attackRun', 'expired');
        tactical.update(200);
        expect(tactical.helmAttackRunPower).toBe(0);
    });

    it('tells the client which ship has its evasion ignored only while shadowing it from within its rear arc', () => {
        const { state, ship, tactical } = createTactical(['laserCannon']);
        const foe = new AiShip(state, { ...shipSetup('player'), goal: { type: 'search-and-destroy' as const }, skill: 1 });
        state.add(foe);
        // Whichever way the foe faces, only one of the ship being ahead of it and behind it is within a 60 degree arc.
        const arc = 60 * Math.PI / 180;
        ship.helmState.shadowTargetId = foe.id;
        ship.helmState.shadowRearArc = arc;

        tactical.update(0);
        const ignored = tactical.helmEvasionIgnoredId;
        expect(ignored === foe.id).toBe(ship.helmState.isShadowingFromBehind(foe));

        ship.helmState.shadowRearArc = 0;
        ship.helmState.shadowTargetId = '';
        tactical.update(100);
        expect(tactical.helmEvasionIgnoredId).toBe('');
    });
});

describe('TacticalState vulnerabilities', () => {
    /** A raider at (10, 0), facing +x, that the tactical ship knows of. */
    function createVulnerable() {
        const fight = createTactical(['laserCannon']);
        const setup = { ...shipSetup('player', 10, 0), goal: { type: 'search-and-destroy' as const }, skill: 1 };
        const target = new AiShip(fight.state, setup);
        fight.state.add(target);
        fight.ship.updateKnownObjects(fight.state.currentTime);
        const subTarget = (id: string) => fight.tactical.subTargetsByTarget.get(target.id)?.subTargets.find(candidate => candidate.id === id);
        return { ...fight, target, subTarget };
    }

    it('is on its system\'s side, unless it says otherwise, and can only be hit from off that side', () => {
        const { tactical, target, subTarget } = createVulnerable();

        expect(tactical.addVulnerability(target.id, 'helm', 'stalledThruster')).toBe(true);
        expect(subTarget('helm:stalledThruster')).toMatchObject({ system: 'helm', aspect: getSideAspect('stern'), arc: vulnerabilityFacingArc });

        expect(tactical.addVulnerability(target.id, 'helm', 'coolantLeak', 'port')).toBe(true);
        expect(subTarget('helm:coolantLeak')).toMatchObject({ system: 'helm', aspect: getSideAspect('port'), arc: vulnerabilityFacingArc });

        // A system can be hit from wider round than that.
        tactical.setSystemSubTargets(target.id, ['helm']);
        expect(subTarget('helm')!.arc).toBeCloseTo(subTargetFacingArc);
        expect(vulnerabilityFacingArc).toBeLessThan(subTargetFacingArc);
    });

    it('can\'t be added twice, or to something that isn\'t a ship it knows of', () => {
        const { tactical, target } = createVulnerable();

        expect(tactical.addVulnerability(target.id, 'helm', 'coolantLeak')).toBe(true);
        expect(tactical.addVulnerability(target.id, 'helm', 'coolantLeak', 'port')).toBe(false);
        expect(tactical.addVulnerability('nothing', 'helm', 'coolantLeak')).toBe(false);
    });

    it('stays while the identified systems change, until it is removed', () => {
        const { tactical, target, subTarget } = createVulnerable();

        tactical.addVulnerability(target.id, 'engineer', 'crackedConduit');
        tactical.setSystemSubTargets(target.id, ['helm', 'science']);
        tactical.setSystemSubTargets(target.id, []);
        expect(subTarget('helm')).toBeUndefined();
        expect(subTarget('engineer:crackedConduit')).toBeDefined();

        expect(tactical.removeVulnerability(target.id, 'engineer', 'crackedConduit')).toBe(true);
        expect(subTarget('engineer:crackedConduit')).toBeUndefined();
        expect(tactical.removeVulnerability(target.id, 'engineer', 'crackedConduit')).toBe(false);
    });

    it('can only be fired at from off its own side', () => {
        const { state, tactical, target, subTarget } = createVulnerable();
        const slot = loadWeapon(tactical);
        slot.charge = 10;
        slot.hasBeenFullyCharged = true;
        const firingState = (id: string) => (tactical as unknown as { getSlotFiringState: (slot: unknown, target: AiShip, subTarget: unknown) => FiringState })
            .getSlotFiringState(slot, target, subTarget(id));

        // The raider has its back to the ship, so its engines can be hit, but not a vulnerability in them on its port side.
        tactical.setSystemSubTargets(target.id, ['helm']);
        tactical.addVulnerability(target.id, 'helm', 'coolantLeak', 'port');
        expect(firingState('helm')).toBe(FiringState.CanFire);
        expect(firingState('helm:coolantLeak')).toBe(FiringState.TargetAspectObscured);

        // Turned to put its port side towards the ship (facing -y, with port to its left, towards -x), it's the other way round.
        target.setMotion(new MotionKeyframe(state.currentTime, 10, 0, Math.PI / 2));
        expect(firingState('helm:coolantLeak')).toBe(FiringState.CanFire);
    });
});

describe('TacticalState system sides', () => {
    /** A raider at (10, 0), facing the given way, with the given setup changes, that the tactical ship knows of. */
    function addTarget(state: ReturnType<typeof createTactical>['state'], ship: AiShip, angle = 0, change?: (setup: ReturnType<typeof shipSetup>) => void) {
        const setup = { ...shipSetup('player', 10, 0), goal: { type: 'search-and-destroy' as const }, skill: 1 };
        change?.(setup);
        const target = new AiShip(state, setup);
        target.setMotion(new MotionKeyframe(state.currentTime, 10, 0, angle));
        state.add(target);
        ship.updateKnownObjects(state.currentTime);
        return target;
    }

    const aspectOf = (tactical: Tactical, targetId: string, system: string) =>
        tactical.subTargetsByTarget.get(targetId)!.subTargets.find(subTarget => subTarget.system === system)!.aspect;

    it('gives each identified system the aspect of the side of its ship it is on', () => {
        const { state, ship, tactical } = createTactical(['laserCannon']);
        const target = addTarget(state, ship);

        tactical.setSystemSubTargets(target.id, ['helm', 'tactical', 'science', 'engineer']);
        expect(aspectOf(tactical, target.id, 'helm')).toBeCloseTo(getSideAspect('stern'));
        expect(aspectOf(tactical, target.id, 'tactical')).toBeCloseTo(getSideAspect('bow'));
        expect(aspectOf(tactical, target.id, 'science')).toBeCloseTo(getSideAspect('port'));
        expect(aspectOf(tactical, target.id, 'engineer')).toBeCloseTo(getSideAspect('starboard'));
    });

    it('puts a system where the ship design says, if it says', () => {
        const { state, ship, tactical } = createTactical(['laserCannon']);
        const target = addTarget(state, ship, 0, (setup) => {
            setup.helm = { ...setup.helm, side: 'port' };
        });

        tactical.setSystemSubTargets(target.id, ['helm']);
        expect(aspectOf(tactical, target.id, 'helm')).toBeCloseTo(getSideAspect('port'));
    });

    it("can't fire at a system on the far side of the target", () => {
        const { state, ship, tactical } = createTactical(['laserCannon']);
        const slot = loadWeapon(tactical);
        slot.charge = 10;
        slot.hasBeenFullyCharged = true;

        // The target faces the shooter, so its engines are on its far side, and its weapons towards the shooter.
        const target = addTarget(state, ship, Math.PI);
        tactical.setSystemSubTargets(target.id, ['helm', 'tactical']);
        const subTargets = tactical.subTargetsByTarget.get(target.id)!.subTargets;
        const firingState = (system: string) => (tactical as unknown as { getSlotFiringState: (slot: unknown, target: AiShip, subTarget: unknown) => FiringState })
            .getSlotFiringState(slot, target, subTargets.find(subTarget => subTarget.system === system));

        expect(firingState('helm')).toBe(FiringState.TargetAspectObscured);
        expect(firingState('tactical')).toBe(FiringState.CanFire);

        // Once it turns its back, it's the other way round.
        target.setMotion(new MotionKeyframe(state.currentTime, 10, 0, 0));
        expect(firingState('helm')).toBe(FiringState.CanFire);
        expect(firingState('tactical')).toBe(FiringState.TargetAspectObscured);
    });
});
