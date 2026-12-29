import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { applyWeaponTrait } from 'src/cards/applyWeaponTrait';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { AiShip } from 'src/state/AiShip';
import { CardCooldownState } from 'src/state/CardCooldownState';
import { CardState } from 'src/state/CardState';
import { shipSetup, setupGameRoom } from 'src/testUtils';
import { describe, it, expect } from 'vitest';
import { chargeDecayInterval } from '../tactical/WeaponSlotState';
import type { HullSystemTile } from '../engineer/HullSystemTile';
import type { SystemEffect } from '../engineer/SystemEffect';

const rooms = setupGameRoom();

function hullTile(ship: AiShip) {
    return ship.engineerState.systems.find(tile => tile.system === 'hull') as HullSystemTile;
}

function createWorld() {
    const state = rooms.createState();
    state.initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');
    const setup = { ...shipSetup('raiders'), goal: { type: 'search-and-destroy' as const }, skill: 1 };
    setup.science = { ...setup.science, cards: ['passiveScan', 'passiveScan', 'invertedChronitonScan', 'coherentBeamScan'] as never, initialHandSize: 2 };
    const scanner = new AiShip(state, setup);
    state.add(scanner);
    const targetSetup = shipSetup('player', 5, 0);
    // Shield capacity comes only from hull cards: 5 emitters give 75.
    targetSetup.hull = { ...targetSetup.hull, cards: Array(5).fill('hullShieldEmitter') };
    // The target's helm holds its first two cards, with two more to draw. Its engineer holds one.
    targetSetup.helm = { ...targetSetup.helm, cards: ['patternAlpha', 'slowAndSteady', 'zigZag', 'strafe'], initialHandSize: 2 };
    targetSetup.engineer = { ...targetSetup.engineer, cards: ['juryRig', 'juryRig'], initialHandSize: 1 };
    const target = new AiShip(state, { ...targetSetup, goal: { type: 'search-and-destroy' }, skill: 1 });
    state.add(target);
    // AI ships start with full shields: empty them, so tests can set them.
    hullTile(target).setShield(0);
    scanner.updateKnownObjects(0);
    return { state, scanner, target };
}

describe('ScienceState scan-slot targeting', () => {
    it('draws from the bottom of the deck for vulnerability rewards', () => {
        const { scanner } = createWorld();
        const bottomCard = scanner.scienceState.deck.at(-1)!;

        scanner.scienceState.drawFromBottom();

        expect(scanner.scienceState.hand).toContain(bottomCard);
        expect(scanner.scienceState.deck).not.toContain(bottomCard);
    });

    it('plays a scan onto a specific scan slot of a target ship', () => {
        const { scanner, target } = createWorld();
        const card = scanner.scienceState.hand[0];

        const played = scanner.scienceState.playCard(card.id, 'passiveScan', 'scan', `target/${target.id}/0`);

        expect(played).not.toBeNull();
        expect(scanner.scienceState.scannedShipId).toBe(target.id);
        // Slot 0 now identifies whichever system the target randomised into it.
        const order = scanner.scienceState.systemOrderByTarget.get(target.id)!;
        expect(order.order[0]).toBeGreaterThan(0);
        // Tactical learned the identified system as a sub-target.
        expect(scanner.tacticalState.subTargetsByTarget.get(target.id)?.subTargets.length).toBe(1);
    });

    it('rejects an invalid slot index, leaving the card in hand', () => {
        const { scanner, target } = createWorld();
        const card = scanner.scienceState.hand[0];
        const handBefore = scanner.scienceState.hand.length;

        const played = scanner.scienceState.playCard(card.id, 'passiveScan', 'enemy', `target/${target.id}/9`);

        expect(played).toBeNull();
        expect(scanner.scienceState.hand.length).toBe(handBefore);
    });

    it('rejects a nonexistent target ship, leaving the card in hand', () => {
        const { scanner } = createWorld();
        const card = scanner.scienceState.hand[0];
        const handBefore = scanner.scienceState.hand.length;

        const played = scanner.scienceState.playCard(card.id, 'passiveScan', 'enemy', 'no-such-object:0');

        expect(played).toBeNull();
        expect(scanner.scienceState.hand.length).toBe(handBefore);
    });
});

describe('ScienceState scanned systems', () => {
    function scan(scanner: AiShip, target: AiShip, scannedSystemIndex: number) {
        const card = scanner.scienceState.hand[0];
        scanner.scienceState.playCard(card.id, card.type, 'scan', `target/${target.id}/${scannedSystemIndex}`);
    }

    it('keeps a scanned system\'s power up to date', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.tacticalState.scannedSystemIndex);
        const scanned = scanner.scienceState.scannedTactical!;
        const powerBefore = target.tacticalState.powerLevel;
        expect(scanned.power).toBe(powerBefore);

        target.tacticalState.adjustPowerLevel(-1);

        expect(scanned.power).toBe(powerBefore - 1);
    });

    it('shows which modifier card was played on a scanned weapon', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.tacticalState.scannedSystemIndex);
        const slot = target.tacticalState.slots[0];

        slot.card = new CardState(999, 'fusionTorpedo');
        slot.modifierCard = 'lowYield';
        target.tacticalState.scienceScanDataChanged.invoke();

        expect(scanner.scienceState.scannedTactical!.weaponSlots[0].modifierCard).toBe('lowYield');
    });

    it('shows the scanned ship\'s hull health and shields, whichever system was scanned', () => {
        const { scanner, target } = createWorld();
        hullTile(target).setShield(40);

        scan(scanner, target, target.helmState.scannedSystemIndex);

        expect(scanner.scannedHull).toMatchObject({
            targetId: target.id,
            health: target.hullState.health,
            maxHealth: target.hullState.maxHealth,
            shield: 40,
            maxShield: target.hullState.maxShield,
        });
    });

    it('keeps the scanned hull\'s health and shields up to date', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        const healthBefore = target.hullState.health;

        hullTile(target).setShield(60);
        expect(scanner.scannedHull.shield).toBe(60);

        hullTile(target).setShield(35);
        expect(scanner.scannedHull.shield).toBe(35);

        hullTile(target).setShield(0);
        expect(scanner.scannedHull.shield).toBe(0);

        target.hullState.adjustHealth(-1);
        expect(scanner.scannedHull.health).toBe(healthBefore - 1);
    });

    it('shows the scanned ship\'s shield tuning', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        expect(scanner.scannedHull.shieldTuning).toBeNull();

        target.hullState.tuneShields('shieldTunedTorpedo');
        expect(scanner.scannedHull.shieldTuning).toBe('shieldTunedTorpedo');

        target.hullState.tuneShields('shieldReinforced');
        expect(scanner.scannedHull.shieldTuning).toBe('shieldReinforced');

        target.hullState.scrambleShields(2);
        expect(scanner.scannedHull.shieldTuning).toBeNull();
    });

    it('scrambles the target\'s shields when a tetryon scan finds a vulnerability', () => {
        const { state, scanner, target } = createWorld();
        hullTile(target).addEffect('shieldTunedEnergy');

        const card = getCardDefinition('tetryonScan');
        card.findVulnerability(state, scanner, target, 'helm', { cost: 2, scrambleCards: 3 });

        expect(hullTile(target).hasEffect('shieldTunedEnergy')).toBe(false);
        expect(hullTile(target).getEffectLevel('shieldScrambled')).toBe(3);
    });

    it('keeps showing the hull after the scan is closed, and while scanning the engineer', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        scanner.scienceState.closeScan();

        hullTile(target).setShield(50);
        expect(scanner.scannedHull.shield).toBe(50);

        // The engineer scan listens to the same hull tile, so mustn't replace the hull's listener.
        scan(scanner, target, target.engineerState.scannedSystemIndex);
        hullTile(target).setShield(60);
        expect(scanner.scannedHull.shield).toBe(60);
    });

    it('stops showing the hull when the scanned ship is lost', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);

        scanner.scienceState.unsubscribeFromShip(target.id);

        expect(scanner.scannedHull.targetId).toBe('');
        expect(hullTile(target).scienceScanDataChanged.hasListener(`${scanner.id}/hull`)).toBe(false);
    });

    it('shows how far through its maneuver a scanned helm is', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        expect(scanner.scienceState.scannedHelm!.maneuverProgress).toBeNull();

        target.helmState.setActiveManeuver(new CardCooldownState(new CardState(998, 'slowAndSteady'), 100, 600, 1));

        expect(scanner.scienceState.scannedHelm!.maneuverProgress).toMatchObject({ startTime: 100, endTime: 600 });

        target.helmState.extendActiveManeuver(300);

        expect(scanner.scienceState.scannedHelm!.maneuverProgress).toMatchObject({ startTime: 100, endTime: 900 });
    });

    it('shows a scanned helm\'s evasion as effects change it', () => {
        const { state, scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        const scanned = scanner.scienceState.scannedHelm!;
        expect(scanned.evasionChance).toBe(0);

        target.helmState.adjustEffectLevel('momentum', 2);
        target.helmState.update(state.currentTime);

        expect(target.helmState.evasion).toBeGreaterThan(0);
        expect(scanned.evasionChance).toBe(target.helmState.evasion);
    });

    it('shows a scanned weapon losing its charge, until it runs out and leaves its slot', () => {
        const { state, scanner, target } = createWorld();
        scan(scanner, target, target.tacticalState.scannedSystemIndex);
        const [slot] = target.tacticalState.slots;
        const [scanned] = scanner.scienceState.scannedTactical!.weaponSlots;
        slot.card = new CardState(999, 'laserCannon');
        slot.addCharge(slot.getParameter('totalCharge'), state.currentTime);
        target.tacticalState.scienceScanDataChanged.invoke();
        expect(scanned.card?.type).toBe('laserCannon');
        expect(scanned.charge).toBe(slot.getParameter('totalCharge'));

        while (slot.card) {
            const { charge } = slot;
            state.currentTime += chargeDecayInterval;
            target.tacticalState.update(state.currentTime);

            expect(slot.charge).toBeLessThan(charge);
            expect(scanned.charge).toBe(slot.charge);
        }

        expect(scanned.card).toBeNull();
    });

    it('shows a scanned deflector as what it is once it has been used', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.scienceState.scannedSystemIndex);
        const scanned = scanner.scienceState.scannedScience!;
        target.updateKnownObjects(0);
        target.scienceState.adjustPowerLevel(5);
        target.scienceState.presetDeflector('Phased', null, null);
        expect(scanned.deflectorCard?.type).toBe('deflectorPhasedGravitonField');

        const { deflectorCard } = target.scienceState;
        expect(target.scienceState.playCard(deflectorCard.id, deflectorCard.type, 'enemy', scanner.id)).not.toBeNull();

        expect(scanned.deflectorCard?.type).toBe('deflectorModulatedGravitonField');
    });

    it('shows what a scanned deflector costs as that changes, even with no cards in the hand to change with it', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.scienceState.scannedSystemIndex);
        const scanned = scanner.scienceState.scannedScience!;
        target.scienceState.discard(target.scienceState.hand.length);
        const cost = scanned.deflectorCard!.getParameter('cost');

        target.scienceState.addEffect('reducedCardCost');

        expect(scanned.deflectorCard!.getParameter('cost')).toBe(cost - 1);
    });
});

describe('ScienceState scanning a system with effects', () => {
    const describeEffects = (effects: Iterable<SystemEffect> | undefined) => [...effects ?? []].map(({ type, level, progress }) => ({ type, level, endTime: progress?.endTime ?? null }));

    const scannedFields = { helm: 'scannedHelm', tactical: 'scannedTactical', science: 'scannedScience', engineer: 'scannedEngineer' } as const;

    it.each(['helm', 'tactical', 'science', 'engineer'] as const)('shows the effects on a scanned %s, as they come and go', (system) => {
        const { scanner, target } = createWorld();
        const tile = target.engineerState.getTile(system);
        tile.addEffect('hacked');
        scanner.scienceState.subscribeToSystem(target, system);
        const shown = () => describeEffects(scanner.scienceState[scannedFields[system]]?.effects);
        expect(shown()).toEqual(describeEffects(tile.effects));
        expect(shown()).toHaveLength(1);

        tile.adjustEffectLevel('tetryonSaturation', 10);
        tile.adjustEffectLevel('tetryonSaturation', 10);
        expect(shown()).toEqual(describeEffects(tile.effects));
        expect(shown()[1]).toMatchObject({ type: 'tetryonSaturation', level: 20 });

        tile.removeEffect('hacked', 'early');
        expect(shown()).toEqual(describeEffects(tile.effects));
        expect(shown()).toHaveLength(1);
    });

    it('doesn\'t show the effects on any system but the one scanned, unless that\'s the engineer', () => {
        const { scanner, target } = createWorld();
        target.tacticalState.addEffect('hacked');

        scanner.scienceState.subscribeToSystem(target, 'helm');

        expect(scanner.scienceState.scannedHelm!.effects).toHaveLength(0);
    });

    it('shows the effects on all six systems when scanning the engineer', () => {
        const { scanner, target } = createWorld();
        scanner.scienceState.subscribeToSystem(target, 'engineer');
        const { systems } = target.engineerState;

        for (const tile of systems) {
            tile.adjustEffectLevel('tetryonSaturation', 10);
        }

        const tiles = [...scanner.scienceState.scannedEngineer!.engineerTiles];
        expect(tiles.map(({ system, side }) => ({ system, side }))).toEqual(systems.map(({ system, side }) => ({ system, side })));
        expect(tiles.map(tile => describeEffects(tile.effects))).toEqual(systems.map(tile => describeEffects(tile.effects)));
        expect(tiles.every(tile => tile.effects.length === 1)).toBe(true);
    });

    it('stops keeping up once the scan is closed', () => {
        const { scanner, target } = createWorld();
        scanner.scienceState.subscribeToSystem(target, 'helm');
        const scan = scanner.scienceState.scannedHelm!;
        scanner.scienceState.closeScan();

        target.helmState.addEffect('hacked');

        expect(scan.effects).toHaveLength(0);
    });
});

describe('ScienceState scanning a ship\'s science', () => {
    /** The scanner scans the target's science, once the target is already scanning whatever is given. */
    function createScannedScience(prepare?: (world: ReturnType<typeof createWorld>) => void) {
        const world = createWorld();
        prepare?.(world);
        world.scanner.scienceState.subscribeToSystem(world.target, 'science');
        return { ...world, scanSystem: () => world.scanner.scienceState.scannedScience!.scanSystem };
    }

    /** Another ship that isn't the scanner or its target. */
    function addThirdShip(state: ReturnType<typeof createWorld>['state']) {
        const ship = new AiShip(state, { ...shipSetup('player', 0, 5), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(ship);
        return ship;
    }

    it('shows which of its systems the scanned ship is already scanning', () => {
        const { scanSystem } = createScannedScience(({ scanner, target }) => target.scienceState.subscribeToSystem(scanner, 'tactical'));

        expect(scanSystem()).toBe('tactical');
    });

    it('keeps up as the scanned ship\'s own scan starts, moves to another system and stops', () => {
        const { scanner, target, scanSystem } = createScannedScience();
        expect(scanSystem()).toBeNull();

        target.scienceState.subscribeToSystem(scanner, 'helm');
        expect(scanSystem()).toBe('helm');

        target.scienceState.subscribeToSystem(scanner, 'engineer');
        expect(scanSystem()).toBe('engineer');

        target.scienceState.closeScan();
        expect(scanSystem()).toBeNull();
    });

    it('keeps up while each ship is scanning the other\'s science', () => {
        const { scanner, target, scanSystem } = createScannedScience();

        target.scienceState.subscribeToSystem(scanner, 'science');
        expect(scanSystem()).toBe('science');
        expect(target.scienceState.scannedScience!.scanSystem).toBe('science');

        scanner.scienceState.subscribeToSystem(target, 'helm');
        expect(target.scienceState.scannedScience!.scanSystem).toBe('helm');
    });

    it('stops once the scanned ship loses track of the one scanning it', () => {
        const { scanner, target, scanSystem } = createScannedScience(({ scanner, target }) => target.scienceState.subscribeToSystem(scanner, 'helm'));
        expect(scanSystem()).toBe('helm');

        target.scienceState.unsubscribeFromShip(scanner.id);

        expect(scanSystem()).toBeNull();
    });

    it('says nothing of a scan of any other ship', () => {
        const { state, scanner, target, scanSystem } = createScannedScience();
        const third = addThirdShip(state);

        target.scienceState.subscribeToSystem(third, 'helm');
        expect(scanSystem()).toBeNull();

        target.scienceState.subscribeToSystem(scanner, 'tactical');
        expect(scanSystem()).toBe('tactical');

        target.scienceState.subscribeToSystem(third, 'tactical');
        expect(scanSystem()).toBeNull();
    });

    it('tells each ship scanning it only of its own systems', () => {
        const { state, scanner, target, scanSystem } = createScannedScience();
        const third = addThirdShip(state);
        third.scienceState.subscribeToSystem(target, 'science');

        target.scienceState.subscribeToSystem(third, 'engineer');

        expect(third.scienceState.scannedScience!.scanSystem).toBe('engineer');
        expect(scanSystem()).toBeNull();
        expect(scanner.scienceState.scannedScience!.targetId).toBe(target.id);
    });
});

describe('ScienceState reading a hand', () => {
    function scan(scanner: AiShip, target: AiShip, scannedSystemIndex: number) {
        const card = scanner.scienceState.hand[0];
        return scanner.scienceState.playCard(card.id, card.type, 'scan', `target/${target.id}/${scannedSystemIndex}`);
    }

    function readHand(scanner: AiShip, target: AiShip, system: CrewRoleName) {
        const card = scanner.scienceState.hand[0];
        return scanner.scienceState.playCard(card.id, card.type, 'scan', `hand/${target.id}/${system}`);
    }

    function cardTypes(cards: Iterable<CardState> | null | undefined) {
        return cards ? [...cards].map(card => card.type) : null;
    }

    it('doesn\'t show a scanned system\'s hand until it\'s read', () => {
        const { scanner, target } = createWorld();

        scan(scanner, target, target.helmState.scannedSystemIndex);

        expect(scanner.scienceState.scannedHelm!.hand).toBeNull();
    });

    it('shows the cards in a scanned system\'s hand once it\'s read, using up the scan card', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        const card = scanner.scienceState.hand[0];

        const played = readHand(scanner, target, 'helm');

        expect(played).not.toBeNull();
        expect(cardTypes(scanner.scienceState.scannedHelm!.hand)).toEqual(['patternAlpha', 'slowAndSteady']);
        expect(scanner.scienceState.hand).not.toContain(card);
        expect(scanner.scienceState.deck).toContain(card);
    });

    it('shows the hand as read but empty when the system holds no cards', () => {
        const { scanner, target } = createWorld();
        target.helmState.discard(2);
        scan(scanner, target, target.helmState.scannedSystemIndex);

        readHand(scanner, target, 'helm');

        expect(scanner.scienceState.scannedHelm!.hand).not.toBeNull();
        expect(scanner.scienceState.scannedHelm!.hand).toHaveLength(0);
    });

    it('shows copies of the cards, with their traits', () => {
        const { scanner, target } = createWorld();
        target.helmState.adjustHealth(-target.helmState.maxHealth);
        scan(scanner, target, target.helmState.scannedSystemIndex);

        readHand(scanner, target, 'helm');

        const shown = scanner.scienceState.scannedHelm!.hand![0];
        expect(shown).not.toBe(target.helmState.hand[0]);
        expect(shown.id).toBe(target.helmState.hand[0].id);
        expect(shown.isDamaged).toBe(true);
    });

    it('keeps the hand up to date as the target draws and plays cards', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');
        const shown = scanner.scienceState.scannedHelm!;

        target.helmState.drawFromTop();
        expect(cardTypes(shown.hand)).toEqual(['patternAlpha', 'slowAndSteady', 'zigZag']);

        target.helmState.adjustPowerLevel(5);
        const played = target.helmState.playCard(target.helmState.hand[0].id, 'patternAlpha', 'no-target', '');
        expect(played).not.toBeNull();
        expect(cardTypes(shown.hand)).toEqual(['slowAndSteady', 'zigZag']);

        target.helmState.discard(2);
        expect(shown.hand).toHaveLength(0);
    });

    it('shows when cards in the hand are damaged', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');

        target.helmState.adjustHealth(-target.helmState.maxHealth);

        expect([...scanner.scienceState.scannedHelm!.hand!].every(card => card.isDamaged)).toBe(true);
    });

    it('shows a trait added to or taken from a card in the hand, without the system being told', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');
        const shown = scanner.scienceState.scannedHelm!;

        target.helmState.hand[1].addTrait('unstable', ExtraTraitType.RemoveOnPlay);
        expect(shown.hand![1].hasTrait('unstable')).toBe(true);

        target.helmState.hand[1].removeTrait('unstable');
        expect(shown.hand![1].hasTrait('unstable')).toBe(false);
    });

    it('shows a change to the cost of a card in the hand', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');
        const card = target.helmState.hand[1];
        const cost = card.getParameter('cost');

        card.modifyParameter('cost', 1);

        expect(scanner.scienceState.scannedHelm!.hand![1].getParameter('cost')).toBe(cost + 1);
    });

    it('shows the cards in the hand that a hit has made unstable', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');

        // A corrupting hit makes the next cards drawn unstable: the ones in the deck, which are drawn into the hand that science sees.
        applyWeaponTrait('corrupting', target.helmState, { amount: 0, traits: ['corrupting'], targetSystem: 'helm' });
        target.helmState.drawFromTop(1);

        expect([...scanner.scienceState.scannedHelm!.hand!].some(card => card.hasTrait('unstable'))).toBe(true);
    });

    it('shows a card that stays in the hand when played losing the traits that go when it\'s played', () => {
        const { scanner, target } = createWorld();
        const card = new CardState(995, 'jam');
        card.addTrait('primary', ExtraTraitType.Normal);
        card.addTrait('unstable', ExtraTraitType.RemoveOnPlay);
        target.helmState.addCardToHand(card);
        target.helmState.adjustPowerLevel(5);
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');
        const shown = () => [...scanner.scienceState.scannedHelm!.hand!].find(other => other.id === card.id)!;
        expect(shown().hasTrait('unstable')).toBe(true);

        target.helmState.playCard(card.id, card.type, 'no-target', '');

        expect(target.helmState.hand).toContain(card);
        expect(shown().hasTrait('unstable')).toBe(false);
    });

    it('keeps an engineer\'s hand up to date', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.engineerState.scannedSystemIndex);
        readHand(scanner, target, 'engineer');
        expect(scanner.scienceState.scannedEngineer!.hand).toHaveLength(1);

        target.engineerState.drawFromTop();

        expect(scanner.scienceState.scannedEngineer!.hand).toHaveLength(2);
    });

    it('stops showing the hand when science scans another system, and has to read it again on coming back', () => {
        const { scanner, target } = createWorld();
        scanner.scienceState.drawFromTop(2);
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');

        scan(scanner, target, target.tacticalState.scannedSystemIndex);
        expect(scanner.scienceState.scannedHelm).toBeNull();
        expect(scanner.scienceState.scannedTactical!.hand).toBeNull();

        scan(scanner, target, target.helmState.scannedSystemIndex);
        expect(scanner.scienceState.scannedHelm!.hand).toBeNull();
    });

    it('stops showing the hand when science scans another ship', () => {
        const { state, scanner, target } = createWorld();
        const other = new AiShip(state, { ...shipSetup('player', 0, 5), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(other);
        scanner.updateKnownObjects(0);
        scanner.scienceState.drawFromTop();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');

        scan(scanner, other, other.helmState.scannedSystemIndex);

        expect(scanner.scienceState.scannedHelm!.targetId).toBe(other.id);
        expect(scanner.scienceState.scannedHelm!.hand).toBeNull();
        // Science no longer follows the first target's hand.
        target.helmState.drawFromTop();
        expect(scanner.scienceState.scannedHelm!.hand).toBeNull();
    });

    it('stops showing the hand when the scan is closed, or the target is lost', () => {
        const { scanner, target } = createWorld();
        scanner.scienceState.drawFromTop(2);
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');

        scanner.scienceState.closeScan();
        expect(scanner.scienceState.scannedHelm).toBeNull();

        scan(scanner, target, target.helmState.scannedSystemIndex);
        expect(scanner.scienceState.scannedHelm!.hand).toBeNull();
        readHand(scanner, target, 'helm');
        scanner.scienceState.unsubscribeFromShip(target.id);
        expect(scanner.scienceState.scannedHelm).toBeNull();
    });

    it('can\'t read the hand of a system that isn\'t being scanned, leaving the card in hand', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        const card = scanner.scienceState.hand[0];

        expect(readHand(scanner, target, 'tactical')).toBeNull();

        expect(scanner.scienceState.hand).toContain(card);
        expect(scanner.scienceState.scannedTactical).toBeNull();
        expect(scanner.scienceState.scannedHelm!.hand).toBeNull();
    });

    it('can\'t read a hand before any of the ship\'s systems are scanned', () => {
        const { scanner, target } = createWorld();

        expect(readHand(scanner, target, 'helm')).toBeNull();
        expect(scanner.scienceState.hand).toHaveLength(2);
    });

    it.each(['helm', 'tactical', 'science', 'engineer'] as const)('shows a scanned %s system\'s power and hand, and stops listening to it once the scan is closed', (system) => {
        const { scanner, target } = createWorld();
        const source = target.getCrewSystem(system);
        scanner.scienceState.drawFromTop();
        scan(scanner, target, source.scannedSystemIndex);
        readHand(scanner, target, system);
        const shown = { helm: scanner.scienceState.scannedHelm, tactical: scanner.scienceState.scannedTactical, science: scanner.scienceState.scannedScience, engineer: scanner.scienceState.scannedEngineer }[system]!;

        source.adjustPowerLevel(1);
        source.addCardToHand(new CardState(996, 'patternAlpha'));

        expect(shown.targetId).toBe(target.id);
        expect(shown.power).toBe(source.powerLevel);
        expect([...shown.hand!].map(card => card.id)).toEqual([...source.hand].map(card => card.id));

        scanner.scienceState.closeScan();

        // Nothing on the target is still listening for this scan.
        expect(source.scienceScanDataChanged.hasListener(scanner.id)).toBe(false);
        expect(target.engineerState.systems.some(tile => tile.scienceScanDataChanged.hasListener(scanner.id))).toBe(false);
    });

    it('doesn\'t use up a second card reading a hand that\'s already read', () => {
        const { scanner, target } = createWorld();
        scanner.scienceState.drawFromTop();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        readHand(scanner, target, 'helm');
        const card = scanner.scienceState.hand[0];

        expect(readHand(scanner, target, 'helm')).toBeNull();
        expect(scanner.scienceState.hand).toContain(card);
    });

    it('still finds a vulnerability on a scanned system, without reading its hand', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        const card = scanner.scienceState.hand[0];

        const played = scanner.scienceState.playCard(card.id, card.type, 'scan', `vuln/${target.id}/helm`);

        expect(played).not.toBeNull();
        expect(scanner.scienceState.identifiedVulnerability).not.toBeNull();
        expect(scanner.scienceState.scannedHelm!.hand).toBeNull();
    });

    it('has no side effect, whichever scan card reads the hand', () => {
        const { scanner, target } = createWorld();
        scan(scanner, target, target.helmState.scannedSystemIndex);
        // An inverted chroniton scan draws science's whole hand from the bottom of the deck when it finds a vulnerability.
        const card = new CardState(997, 'invertedChronitonScan');
        scanner.scienceState.addCardToHand(card);
        const handBefore = scanner.scienceState.hand.length;

        scanner.scienceState.playCard(card.id, card.type, 'scan', `hand/${target.id}/helm`);

        expect(scanner.scienceState.scannedHelm!.hand).not.toBeNull();
        expect(scanner.scienceState.hand).toHaveLength(handBefore - 1);
        expect(scanner.scienceState.identifiedVulnerability).toBeNull();
    });
});

describe('ScienceState deflector slots', () => {
    function load(scanner: AiShip, id: number, type: CardType, slot: 'modifier' | 'substance' | 'delivery') {
        const card = new CardState(id, type);
        scanner.scienceState.hand.push(card);
        expect(scanner.scienceState.playCard(card.id, type, 'scan', `deflector/${slot}`)).not.toBeNull();
        return card;
    }

    function loadSubstance(scanner: AiShip, id: number, type: 'tetryonScan' | 'polaronScan') {
        return load(scanner, id, type, 'substance');
    }

    it('takes what a card gave the deflector away again as it\'s unmounted, leaving what the others gave it', () => {
        const { scanner } = createWorld();
        const science = scanner.scienceState;
        science.adjustPowerLevel(5);
        load(scanner, 9001, 'phasedBurstScan', 'modifier');
        load(scanner, 9002, 'tetryonScan', 'substance');
        load(scanner, 9003, 'phasedBurstScan', 'delivery');
        expect(science.deflectorCard.type).toBe('deflectorPhasedTetryonBurst');

        science.unmountModifierCard();
        expect(science.deflectorCard.type).toBe('deflectorModulatedTetryonBurst');

        science.unmountDeliveryCard();
        expect(science.deflectorCard.type).toBe('deflectorModulatedTetryonField');

        science.unmountSubstanceCard();
        expect(science.deflectorCard.type).toBe('deflectorModulatedGravitonField');
    });

    it('only takes a card that has the part the slot is for, whatever a phone says', () => {
        const { scanner } = createWorld();
        const science = scanner.scienceState;
        science.adjustPowerLevel(5);
        const card = new CardState(9001, 'tetryonScan');
        science.hand.push(card);

        for (const slot of ['modifier', 'delivery', 'anythingElse']) {
            expect(science.playCard(card.id, 'tetryonScan', 'scan', `deflector/${slot}`)).toBeNull();
        }

        expect(science.hand).toContain(card);
        expect([science.modifierSlotCard, science.substanceSlotCard, science.deliverySlotCard]).toEqual([null, null, null]);
    });

    it('can still send state to clients after a card is unmounted from a slot into the deck', async () => {
        const { scanner } = createWorld();
        const room = await rooms.connectClient();
        Object.assign(scanner.scienceState, { powerLevel: 5 });
        const card = loadSubstance(scanner, 9001, 'tetryonScan');
        room.broadcastPatch();

        scanner.scienceState.unmountSubstanceCard();

        expect(scanner.scienceState.substanceSlotCard).toBeNull();
        expect(scanner.scienceState.deck).toContain(card);
        expect(() => room.broadcastPatch()).not.toThrow();
    });

    it('can still send state to clients after a slotted card is displaced back into the hand', async () => {
        const { scanner } = createWorld();
        const room = await rooms.connectClient();
        Object.assign(scanner.scienceState, { powerLevel: 5 });
        const first = loadSubstance(scanner, 9001, 'tetryonScan');
        room.broadcastPatch();

        const second = loadSubstance(scanner, 9002, 'polaronScan');

        expect(scanner.scienceState.substanceSlotCard).toBe(second);
        expect(scanner.scienceState.hand).toContain(first);
        expect(() => room.broadcastPatch()).not.toThrow();
    });

    it('can still send state to clients when an encounter ends with a once-slotted card back in the hand', async () => {
        const state = rooms.createState();
        state.initFactions([{ id: 'raiders' }], 'raiders');
        const setup = { ...shipSetup('raiders'), goal: { type: 'search-and-destroy' as const }, skill: 1 };
        setup.science = { ...setup.science, cards: ['tetryonScan', 'passiveScan'] as never, initialHandSize: 2 };
        const ship = new AiShip(state, setup);
        state.add(ship);
        const science = ship.scienceState;
        Object.assign(science, { powerLevel: 5 });
        const room = await rooms.connectClient();
        const card = science.hand.find(candidate => candidate.type === 'tetryonScan')!;
        expect(science.playCard(card.id, 'tetryonScan', 'scan', 'deflector/substance')).not.toBeNull();
        room.broadcastPatch();
        science.unmountSubstanceCard();
        room.broadcastPatch();
        science.drawFromBottom();
        expect(science.hand).toContain(card);
        room.broadcastPatch();

        science.cleanupAfterEncounter();

        expect(() => room.broadcastPatch()).not.toThrow();
    });
});
