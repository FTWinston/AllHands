import fs from 'fs';
import os from 'os';
import path from 'path';
import { cardRangeEncounterId } from 'common-data/features/cards/types/CardRangeInfo';
import { type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { blastRadius } from 'common-data/features/cards/utils/weaponTraitStats';
import { defaultSystemSides, getAspectSide } from 'common-data/features/ships/types/SystemSide';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { distance } from 'common-data/features/space/utils/vectors';
import { getCardDefinition as getEngineCardDefinition } from 'src/cards/getEngineCardDefinition';
import { DEV_TOOLS_ENABLED } from 'src/devTools';
import { AiShip } from 'src/state/AiShip';
import { seededRandom, setupGameRoom, startCampaign } from 'src/testUtils';
import { getHostileShips } from 'src/utils/shipQueries';
import { describe, expect, it } from 'vitest';
import { registerEncounters } from '../EncounterRegistry';
import { getCardRangeCardTypes, getCardRangeDefinition, getCardRangeExtras } from './cardRangeCards';
import { cardRangeDefinition, CardRangeEncounter, respawnDelayMs, targetEvasion } from './CardRangeEncounter';
import { createFileStore, createMemoryStore, type CardRangeProgress } from './cardRangeProgress';
import { CardRangeSession } from './CardRangeSession';
import type { Campaign } from 'src/campaign/Campaign';
import type { GameState } from 'src/state/GameState';

// It's only registered already if the dev tools are enabled, but these don't need them.
if (!DEV_TOOLS_ENABLED) {
    registerEncounters([cardRangeDefinition]);
}

const rooms = setupGameRoom();

function createSession(initial?: CardRangeProgress) {
    const state = rooms.createState(seededRandom(5));
    const { campaign, ships: [ship] } = startCampaign(state);
    campaign.dismissMessage();
    const store = createMemoryStore(initial);
    const session = new CardRangeSession({ campaign }, store);
    return { state, campaign, ship, store, session };
}

function getEncounter(campaign: Campaign) {
    const encounter = campaign.activeEncounter;
    expect(encounter).toBeInstanceOf(CardRangeEncounter);
    return encounter as CardRangeEncounter;
}

function handCount(hand: Iterable<{ type: string }>, cardType: CardType) {
    return [...hand].filter(card => card.type === cardType).length;
}

/** The friendly ships on the range. */
function getAllies(state: GameState) {
    const playerFaction = state.playerFaction!;
    return [...state.objects.values()].filter((object): object is AiShip => object instanceof AiShip
        && state.factionRegistry.getRelationshipBetween(playerFaction, object.faction) === RelationshipType.Friendly);
}

/** Lets the whole game run, ships and all, for a while. */
function runGame(state: GameState, durationMs: number, stepMs = 50) {
    for (let elapsed = 0; elapsed < durationMs; elapsed += stepMs) {
        state.tick(stepMs);
    }
}

/** How far each target is from the given ship. */
function targetDistances(state: GameState, from: { getPosition(time: number): { x: number; y: number } }) {
    const position = from.getPosition(state.currentTime);
    return getHostileShips(state).map(target => distance(target.getPosition(state.currentTime), position));
}

/** Lets game time pass, as the campaign sees it. */
function passTime(campaign: Campaign, durationMs: number, stepMs = 100) {
    for (let elapsed = 0; elapsed < durationMs; elapsed += stepMs) {
        campaign.state.currentTime += stepMs;
        campaign.tick(stepMs);
    }
}

describe('Card range cards', () => {
    it('goes through every card system by system, leaving out choice cards\' options', () => {
        const cardTypes = getCardRangeCardTypes();
        const systems = cardTypes.map(cardType => getCardRangeDefinition(cardType).system);

        expect(systems[0]).toBe('helm');
        expect(systems.at(-1)).toBe('reactor');
        expect(new Set(cardTypes).size).toBe(cardTypes.length);
        expect(cardTypes).toContain('laserCannon');
        expect(cardTypes).toContain('hullShieldEmitter');
        expect(cardTypes).not.toContain('sweepLeft');
    });

    it('adds what each kind of card needs', () => {
        expect(getCardRangeExtras('slowAndSteady')).toEqual({
            loadWeapon: false, ally: false, damageSystems: false, enemiesFire: false,
            readyWeapons: [], targetsEvade: false, systemsIdentified: false, extraPower: 0, helpers: [],
        });
        expect(getCardRangeExtras('flare').enemiesFire).toBe(true);

        const weaponCard = getCardRangeCardTypes().find(cardType => getCardRangeDefinition(cardType).targetType === 'weapon')!;
        expect(getCardRangeExtras(weaponCard).loadWeapon).toBe(true);

        expect(getCardRangeExtras('precisionFocus').targetsEvade).toBe(true);
        expect(getCardRangeExtras('holdFire').targetsEvade).toBe(true);
        expect(getCardRangeExtras('highYield').targetsEvade).toBe(false);
        expect(getCardRangeExtras('laserCannon').extraPower).toBe(0);
        expect(getCardRangeExtras('photonicCannon').extraPower).toBe(2);
    });

    it('gives cards about Lock weapons to fire', () => {
        for (const cardType of ['acquireLock', 'holdFire', 'paintTarget', 'alphaStrike'] as const) {
            expect(getCardRangeExtras(cardType).readyWeapons.length).toBe(2);
        }
    });

    it('deals a weapon some modifiers, worth enough charge to load it', () => {
        const helpers = getCardRangeExtras('siegeLance').helpers;

        expect(helpers.slice(0, 3)).toEqual(['photonicCannon', 'overcharge', 'fullSpread']);
        expect(chargeValue(helpers.slice(0, 3))).toBeGreaterThanOrEqual(getCardRangeDefinition('siegeLance').parameters.totalCharge!);
        // It wants Lock as well, so a Lock builder comes after.
        expect(getEngineCardDefinition(helpers[3]).synergy?.provides).toContain('lock');
    });

    it('deals a modifier a weapon and a couple more modifiers, worth enough to charge the weapon loaded for it, but never itself', () => {
        expect(getCardRangeExtras('highYield').helpers).toEqual(['fusionTorpedo', 'overcharge', 'fullSpread']);
        expect(getCardRangeExtras('overcharge').helpers.slice(0, 3)).toEqual(['fusionTorpedo', 'fullSpread', 'precisionFocus']);

        // The Laser Cannon loaded for it.
        for (const modifier of ['highYield', 'phaseShift', 'overcharge', 'fullSpread', 'powerCell'] as const) {
            expect(chargeValue(getCardRangeExtras(modifier).helpers)).toBeGreaterThanOrEqual(getCardRangeDefinition('laserCannon').parameters.totalCharge!);
        }
    });

    it('puts charge first for a tactical card that also wants its style built up, keeping room in the hand for the card itself', () => {
        const helpers = getCardRangeExtras('sustainedFire').helpers;

        expect(helpers.slice(0, 3)).toEqual(['fusionTorpedo', 'overcharge', 'fullSpread']);
        expect(helpers.length).toBe(4);
        expect(getEngineCardDefinition(helpers[3]).synergy?.provides).toContain('weaponCharge');
    });

    it('deals momentum builders with a card that spends Momentum, those that build the most first', () => {
        const helpers = getCardRangeExtras('juke').helpers;

        expect(helpers.length).toBe(2);
        for (const helper of helpers) {
            expect(getCardRangeDefinition(helper).system).toBe('helm');
            expect(getEngineCardDefinition(helper).synergy?.provides).toContain('momentum');
            expect(getEngineCardDefinition(helper).synergy?.wants ?? []).toEqual([]);
        }
        expect(getCardRangeDefinition(helpers[0]).parameters).toHaveProperty('momentum');
    });
});

/** How much charge the given cards are worth, spent on a weapon's meter: a card's chargeValue, or else its cost. */
function chargeValue(cardTypes: readonly CardType[]): number {
    return cardTypes.reduce((total, cardType) => {
        const parameters = getCardRangeDefinition(cardType).parameters as Record<string, number | undefined>;
        return total + (parameters['chargeValue'] ?? parameters['cost'] ?? 0);
    }, 0);
}

describe('Card range', () => {
    it('loads the range with passive targets ahead, and deals the card to its crew member, with the power to play it', () => {
        const { state, campaign, ship, session } = createSession();

        expect(session.start('photonicCannon')).toBe(true);

        expect(state.encounter?.encounterId).toBe(cardRangeEncounterId);
        expect(getEncounter(campaign).currentCard).toBe('photonicCannon');

        const targets = getHostileShips(state);
        expect(targets.length).toBe(2);
        for (const target of targets) {
            expect(target.getPosition(state.currentTime).x).toBeGreaterThan(0);
        }

        const card = ship.tacticalState.hand.find(candidate => candidate.type === 'photonicCannon')!;
        expect(card).toBeDefined();
        expect(card.hasTrait('expendable')).toBe(true);
        // Or it couldn't be spent on charging or repairs.
        expect(card.hasTrait('priority')).toBe(false);
        expect(ship.tacticalState.powerLevel).toBeGreaterThanOrEqual(Math.min(card.getParameter('cost'), ship.tacticalState.maxPowerLevel));
    });

    it('deals the card again on replay, without setting the range up afresh', () => {
        const { campaign, ship, session } = createSession();
        session.start('laserCannon');
        const encounter = getEncounter(campaign);
        const before = handCount(ship.tacticalState.hand, 'laserCannon');

        expect(session.handle({ action: 'replay' })).toBe(true);

        expect(getEncounter(campaign)).toBe(encounter);
        expect(handCount(ship.tacticalState.hand, 'laserCannon')).toBe(before + 1);
    });

    it('sets the range up afresh on reset', () => {
        const { state, campaign, session } = createSession();
        session.start('laserCannon');
        const encounter = getEncounter(campaign);

        expect(session.handle({ action: 'reset' })).toBe(true);

        expect(getEncounter(campaign)).not.toBe(encounter);
        expect(getHostileShips(state).length).toBe(2);
    });

    it('steps to the next and previous cards, wrapping around, and can skip those with a status', () => {
        const cardTypes = getCardRangeCardTypes();
        const { session } = createSession({ current: cardTypes[0], cards: { [cardTypes[1]]: { status: 'pass' } } });

        session.handle({ action: 'step', delta: -1 });
        expect(session.currentCard).toBe(cardTypes.at(-1));

        session.handle({ action: 'step', delta: 1 });
        session.handle({ action: 'step', delta: 1, untestedOnly: true });
        expect(session.currentCard).toBe(cardTypes[2]);
    });

    it('keeps how each card went, and picks up at the card last tried', () => {
        const { campaign, store, session } = createSession();
        session.start('flare');

        session.handle({ action: 'mark', status: 'fail', note: '  No flare drawn  ' });
        expect(store.progress).toEqual({ current: 'flare', cards: { flare: { status: 'fail', note: 'No flare drawn' } } });

        // A note left out is kept, and a null status clears it.
        session.handle({ action: 'mark', status: null });
        expect(store.progress.cards.flare).toEqual({ note: 'No flare drawn' });

        session.handle({ action: 'mark', status: null, note: '' });
        expect(store.progress.cards).toEqual({});

        const next = new CardRangeSession({ campaign }, store);
        expect(next.currentCard).toBe('flare');
    });

    it('keeps the setup chosen from card to card, and saves it', () => {
        const { state, store, session } = createSession();
        session.start('laserCannon');
        expect(getAllies(state).length).toBe(0);

        expect(session.handle({ action: 'setup', setup: { ally: true } })).toBe(true);
        expect(getAllies(state).length).toBe(1);

        session.handle({ action: 'step', delta: 1 });
        expect(getAllies(state).length).toBe(1);
        expect(store.progress.setup).toEqual({ enemyMove: 'still', enemiesFire: false, ally: true, damageSystems: false });
        expect(session.getInfo().setup.ally).toBe(true);
    });

    it('loads a weapon for cards played on one, and damages the crew systems when asked', () => {
        const { ship, session } = createSession();
        const weaponCard = getCardRangeCardTypes().find(cardType => getCardRangeDefinition(cardType).targetType === 'weapon')!;

        session.start(weaponCard);
        expect(ship.tacticalState.slots[0].card).not.toBeNull();

        const fullHealth = ship.helmState.health;
        session.handle({ action: 'setup', setup: { damageSystems: true } });
        expect(ship.helmState.health).toBeLessThan(fullHealth);
    });

    it('has weapons charged and ready for Alpha Strike, and loads them again on replay', () => {
        const { ship, session } = createSession();
        const { slots } = ship.tacticalState;

        session.start('alphaStrike');
        expect(slots.length).toBeGreaterThanOrEqual(2);
        for (const slot of slots.slice(0, 2)) {
            expect(slot.card).not.toBeNull();
            expect(slot.hasBeenFullyCharged).toBe(true);
        }

        const type = slots[1].card!.type;
        slots[1].clear();
        session.handle({ action: 'replay' });
        expect(slots[1].card?.type).toBe(type);
        expect(slots[1].hasBeenFullyCharged).toBe(true);
    });

    it('makes targets that sit still hard to hit, for a card that makes shots more accurate', () => {
        const { state, session } = createSession();

        session.start('highYield');
        expect(getHostileShips(state).map(target => target.helmState.evasionModifier)).toEqual([0, 0]);

        session.start('precisionFocus');
        expect(getHostileShips(state).map(target => target.helmState.evasionModifier)).toEqual([targetEvasion, targetEvasion]);
    });

    it('has the targets close enough together for a blast to catch both, and the nearest within reach of every weapon', () => {
        const { state, ship, session } = createSession();
        session.start('proximityFuse');
        const [first, second] = getHostileShips(state).map(target => target.getPosition(state.currentTime));
        expect(distance(first, second)).toBeLessThan(blastRadius);

        for (const cardType of getCardRangeCardTypes()) {
            const definition = getCardRangeDefinition(cardType);
            if (definition.targetType === 'weapon-slot') {
                session.start(cardType);
                expect(Math.min(...targetDistances(state, ship)), cardType).toBeLessThan(definition.parameters.maxRange);
            }
        }
    });

    it('identifies the targets\' systems for a card that needs one aimed at', () => {
        const { state, ship, session } = createSession();
        session.start('exploit');

        for (const target of getHostileShips(state)) {
            expect(ship.scienceState.hasRevealed(target, 'tactical')).toBe(true);

            // Each is on its own side of the ship, even though they're identified before the ship is on sensors.
            const { subTargets } = ship.tacticalState.subTargetsByTarget.get(target.id)!;
            const sides = Object.fromEntries(subTargets.map(({ system, aspect }) => [system, aspect === null ? null : getAspectSide(aspect)]));
            expect(sides).toEqual(defaultSystemSides);
        }
    });

    it('loads a cannon for a modifier, and deals tactical enough to charge it as well as the modifier, with room in the hand for all of them', () => {
        const { ship, session } = createSession();

        session.start('extendedRange');
        const tactical = ship.tacticalState;
        expect(tactical.slots[0].card?.type).toBe('laserCannon');
        for (const cardType of ['extendedRange', 'fusionTorpedo', 'overcharge', 'fullSpread'] as const) {
            expect(handCount(tactical.hand, cardType)).toBe(1);
        }
        expect(tactical.hand.length).toBeLessThanOrEqual(tactical.maxHandSize);
    });

    it('deals cards that can be spent to charge the weapon, enough to load it', () => {
        const { ship, session } = createSession();

        for (const cardType of ['siegeLance', 'capacitorBypass', 'powerCell'] as const) {
            session.start(cardType);
            const tactical = ship.tacticalState;
            const slot = tactical.slots[0];
            if (cardType === 'siegeLance') {
                expect(tactical.playCard(tactical.hand.find(card => card.type === cardType)!.id, cardType, 'weapon-slot', slot.id)).not.toBeNull();
            }

            for (const helper of getCardRangeExtras(cardType).helpers.slice(0, 3)) {
                if (!slot.hasBeenFullyCharged) {
                    expect(tactical.chargeWeaponSlot(tactical.hand.find(card => card.type === helper)!.id, slot.id)).toBe(true);
                }
            }
            expect(slot.hasBeenFullyCharged).toBe(true);
        }

        // The card being tried can be spent too.
        session.start('powerCell');
        const { hand, slots } = ship.tacticalState;
        expect(ship.tacticalState.chargeWeaponSlot(hand.find(card => card.type === 'powerCell')!.id, slots[0].id)).toBe(true);
    });

    it('deals again what was spent on replay, without overfilling the hand or adding to the ship\'s own cards', () => {
        const { campaign, ship, session } = createSession();
        const tactical = ship.tacticalState;
        const ownCards = (cards: Iterable<{ id: number }>) => [...cards].map(card => card.id).sort((a, b) => a - b);
        const { maxHealth } = tactical;
        const before = ownCards([...tactical.deck, ...tactical.hand]);

        session.start('capacitorBypass');
        for (let i = 0; i < 3; i++) {
            const card = tactical.hand.find(candidate => candidate.type === 'fullSpread')!;
            tactical.slots[0].charge = 0;
            expect(tactical.chargeWeaponSlot(card.id, tactical.slots[0].id)).toBe(true);
            expect(tactical.deck.includes(card)).toBe(false);

            session.handle({ action: 'replay' });
            expect(handCount(tactical.hand, 'fullSpread')).toBe(1);
            expect(handCount(tactical.hand, 'capacitorBypass')).toBeGreaterThan(0);
            expect(tactical.hand.length).toBeLessThanOrEqual(tactical.maxHandSize);
        }

        campaign.devLoadEncounter('cardRange');
        expect(ownCards([...tactical.deck, ...tactical.hand])).toEqual(before);
        expect(tactical.maxHealth).toBe(maxHealth);
    });

    it('deals the helpers with the card, and deals any that have been played again on replay', () => {
        const { ship, session } = createSession();
        const [helper] = getCardRangeExtras('juke').helpers;

        session.start('juke');
        const helm = ship.helmState;
        expect(handCount(helm.hand, 'juke')).toBe(1);
        expect(handCount(helm.hand, helper)).toBe(1);

        helm.removeCard(helm.hand.find(card => card.type === helper)!.id);
        session.handle({ action: 'replay' });

        expect(handCount(helm.hand, 'juke')).toBe(2);
        expect(handCount(helm.hand, helper)).toBe(1);
    });

    it('has the targets sit still, unless they\'re set to move', () => {
        const { state, ship, session } = createSession();
        session.start('laserCannon');
        const before = targetDistances(state, ship);

        runGame(state, 8000);

        targetDistances(state, ship).forEach((after, index) => expect(after).toBeCloseTo(before[index], 1));
    });

    it('has targets that sit still take aim at the player ship when set to fire, without moving', () => {
        const { state, ship, session } = createSession();
        session.handle({ action: 'setup', setup: { enemiesFire: true } });
        session.start('laserCannon');
        const before = targetDistances(state, ship);

        runGame(state, 8000);

        for (const target of getHostileShips(state)) {
            expect(target.ai.blackboard.targetId).toBe(ship.id);
        }
        targetDistances(state, ship).forEach((after, index) => expect(after).toBeCloseTo(before[index], 1));
    });

    it('has the targets come at the player ship when set to attack it', () => {
        const { state, ship, session } = createSession();
        session.handle({ action: 'setup', setup: { enemyMove: 'attackYou' } });
        session.start('laserCannon');
        const before = Math.max(...targetDistances(state, ship));

        runGame(state, 15000);

        expect(Math.max(...targetDistances(state, ship))).toBeLessThan(before);
    });

    it('has the targets run from the player ship when set to flee, and brings them back once they get away', () => {
        const { state, campaign, ship, session } = createSession();
        session.handle({ action: 'setup', setup: { enemyMove: 'flee' } });
        session.start('laserCannon');
        const before = Math.min(...targetDistances(state, ship));

        for (const target of getHostileShips(state)) {
            expect(target.ai.commander.isWithdrawing).toBe(true);
        }

        // Long enough for them to have drawn a maneuver, and got the power for it, whatever order their cards are in.
        runGame(state, 8000);
        expect(Math.min(...targetDistances(state, ship))).toBeGreaterThan(before);

        const [target] = getHostileShips(state);
        target.depart();
        const remaining = getHostileShips(state).length;
        passTime(campaign, respawnDelayMs + 200);
        expect(getHostileShips(state).length).toBe(remaining + 1);
    });

    it('has the targets go for the friendly ship when set to attack it', () => {
        const { state, session } = createSession();
        session.handle({ action: 'setup', setup: { enemyMove: 'attackAlly' } });
        session.start('laserCannon');

        const [ally] = getAllies(state);
        expect(ally).toBeDefined();
        for (const target of getHostileShips(state)) {
            expect(state.factionRegistry.areHostile(target, ally)).toBe(true);
            expect(target.ai.commander.goal).toEqual({ type: 'search-and-destroy', prefer: ally.id });
        }

        const before = Math.max(...targetDistances(state, ally));
        runGame(state, 15000);
        expect(Math.max(...targetDistances(state, ally))).toBeLessThan(before);
    });

    it('points the targets at a new ally once the old one is destroyed', () => {
        const { state, campaign, session } = createSession();
        session.handle({ action: 'setup', setup: { enemyMove: 'attackAlly' } });
        session.start('laserCannon');

        getAllies(state)[0].destroy();
        passTime(campaign, respawnDelayMs + 200);

        const [ally] = getAllies(state);
        for (const target of getHostileShips(state)) {
            expect(target.ai.commander.goal).toEqual({ type: 'search-and-destroy', prefer: ally.id });
        }
    });

    it('only goes through the cards of the system picked, starting at the first of them not yet tried', () => {
        const cardTypes = getCardRangeCardTypes();
        const tactical = cardTypes.filter(cardType => getCardRangeDefinition(cardType).system === 'tactical');
        const { store, session } = createSession({ current: cardTypes[0], cards: { [tactical[0]]: { status: 'pass' } } });

        expect(session.handle({ action: 'filter', system: 'tactical' })).toBe(true);
        expect(session.currentCard).toBe(tactical[1]);
        expect(store.progress.system).toBe('tactical');
        expect(session.getInfo().system).toBe('tactical');

        session.handle({ action: 'step', delta: -1 });
        session.handle({ action: 'step', delta: -1 });
        expect(session.currentCard).toBe(tactical.at(-1));

        session.handle({ action: 'filter', system: null });
        expect(store.progress.system).toBeUndefined();
        expect(session.currentCard).toBe(tactical.at(-1));
    });

    it('brings a target back a while after it\'s destroyed', () => {
        const { state, campaign, session } = createSession();
        session.start('laserCannon');

        getHostileShips(state)[0].destroy();
        expect(getHostileShips(state).length).toBe(1);

        passTime(campaign, respawnDelayMs + 200);
        expect(getHostileShips(state).length).toBe(2);
    });

    it('plays a hull card from the hull\'s deck, and takes it back out once the range is set up afresh', () => {
        const { ship, session } = createSession();
        const hull = ship.hullState;
        const deckSize = hull.deck.length;
        const maxHealth = hull.maxHealth;

        session.start('hullVolatileEmitter');
        expect(hull.maxHealth).toBe(maxHealth + 1);
        expect(hull.deck.some(card => card.type === 'hullVolatileEmitter')).toBe(true);

        session.handle({ action: 'go', cardType: 'laserCannon' });
        expect(hull.maxHealth).toBe(maxHealth);
        expect(hull.deck.length).toBe(deckSize);
        expect(hull.deck.some(card => card.type === 'hullVolatileEmitter')).toBe(false);
    });

    it('takes back the power it gave when another encounter is loaded', () => {
        const { campaign, ship, session } = createSession();
        const tactical = ship.tacticalState;
        const power = tactical.powerLevel;

        session.start('photonicCannon');
        expect(tactical.powerLevel).toBeGreaterThan(power);

        campaign.devLoadEncounter('skirmish');
        expect(tactical.powerLevel).toBe(power);
        expect(session.getInfo().active).toBe(false);
    });

    it('refuses cards it doesn\'t know', () => {
        const { session } = createSession();

        expect(session.start('notACard')).toBe(false);
        expect(session.handle({ action: 'go', cardType: 'notACard' as CardType })).toBe(false);
    });
});

describe('Card range progress file', () => {
    function tempFile() {
        return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'card-range-')), 'docs', 'card-range.json');
    }

    it('saves and loads progress, dropping anything it doesn\'t understand', () => {
        const file = tempFile();
        const store = createFileStore(file);

        expect(store.load()).toEqual({ cards: {} });

        const setup = { enemyMove: 'flee', enemiesFire: true, ally: false, damageSystems: false } as const;
        store.save({ current: 'flare', system: 'tactical', setup, cards: { flare: { status: 'pass', note: 'Fine' } } });
        expect(store.load()).toEqual({ current: 'flare', system: 'tactical', setup, cards: { flare: { status: 'pass', note: 'Fine' } } });

        // Earlier versions' presets are dropped, as is a system or setup that isn't understood.
        fs.writeFileSync(file, JSON.stringify({
            current: 3,
            system: 'bridge',
            setup: { enemyMove: 'dance', ally: true },
            cards: { flare: { status: 'maybe', note: 'Kept' }, laserCannon: {}, matchCourse: { preset: 'live' } },
        }));
        expect(store.load()).toEqual({ setup: { enemyMove: 'still', enemiesFire: false, ally: true, damageSystems: false }, cards: { flare: { note: 'Kept' } } });
    });

    it('leaves a file it can\'t read alone', () => {
        const file = tempFile();
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, '{ not json');

        const store = createFileStore(file);
        expect(store.load()).toEqual({ cards: {} });

        store.save({ cards: { flare: { status: 'pass' } } });
        expect(fs.readFileSync(file, 'utf-8')).toBe('{ not json');
    });
});
