import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { playerShipSetup } from 'engine/campaign/playerShipSetup';
import { getReactorCardTypeForSystem } from 'common-data/features/cards/utils/getReactorCardTypeForSystem';
import { getSystemsFedBy } from 'engine/cards/reactorFeed';
import { CardState } from 'engine/state/CardState';
import { PlayerShip } from 'engine/state/PlayerShip';
import { setupGameRoom } from 'engine/testUtils';
import { describe, expect, it } from 'vitest';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';

const rooms = setupGameRoom();

/** A ship whose reactor will next draw a card for each of the given systems, in that order, with every crew hand empty. */
function createShip(...nextSystems: ShipSystem[]) {
    const state = rooms.createState();
    const ship = new PlayerShip(state, playerShipSetup);
    state.add(ship);
    ship.startEncounter();

    for (const system of [...nextSystems].reverse()) {
        // Taken from the end, so as not to take one that's already been put on top.
        const type = getReactorCardTypeForSystem(system);
        const card = [...ship.reactorState.deck].reverse().find(candidate => candidate.type === type)!;
        ship.reactorState.moveToTopOfDeck(card.id);
    }

    for (const system of [ship.helmState, ship.scienceState, ship.tacticalState, ship.engineerState]) {
        system.discard(system.hand.length);
    }

    const tile = (system: ShipSystem) => ship.engineerState.systems.find(candidate => candidate.system === system)!;

    /** Plays a new card of the given type from the engineer's hand, and says whether it was played. */
    const play = (type: CardType, targetId?: string) => {
        const card = new CardState(ship.getCardId(), type);
        ship.engineerState.addCardToHand(card);
        const played = ship.engineerState.playCard(card.id, type, targetId ? 'system' : 'no-target', targetId ?? '') !== null;
        ship.engineerState.removeCard(card.id);
        return played;
    };

    const drawReactorCards = (count: number) => ship.reactorState.drawFromTop(count);
    const handSizes = () => ({ helm: ship.helmState.hand.length, science: ship.scienceState.hand.length, tactical: ship.tacticalState.hand.length });

    return { state, ship, tile, play, drawReactorCards, handSizes };
}

/** One at a time, as the reactor does: its hand only holds one. */
function drawEach(draw: (count: number) => void, count: number) {
    for (let i = 0; i < count; i++) {
        draw(1);
    }
}

describe('Reroute', () => {
    it('gives a system the draws of the next 4 reactor cards, instead of the systems they were for', () => {
        const { ship, play, drawReactorCards, handSizes } = createShip('helm', 'science', 'tactical', 'helm', 'science');
        expect(cardDefinitions.reroute).toMatchObject({ targetType: 'system', system: 'engineer', parameters: { cost: 1, cards: 4 } });

        expect(play('reroute', 'tactical')).toBe(true);
        drawEach(drawReactorCards, 4);
        expect(handSizes()).toEqual({ helm: 0, science: 0, tactical: 4 });

        // The fifth is as it was, and the first four are too, now they've been drawn.
        drawReactorCards(1);
        expect(handSizes()).toEqual({ helm: 0, science: 1, tactical: 4 });
        expect([...ship.reactorState.deck].flatMap(card => [...card.extraTraits.keys()])).toEqual([]);
    });

    it('replaces an earlier Reroute, and marks no card that already feeds that system', () => {
        const { ship, play } = createShip('helm', 'science', 'tactical', 'helm');

        play('reroute', 'tactical');
        expect(play('reroute', 'helm')).toBe(true);

        const next = ship.reactorState.deck.slice(0, 4);
        expect(next.map(getSystemsFedBy)).toEqual([['helm'], ['helm'], ['helm'], ['helm']]);
        expect(next.map(card => [...card.extraTraits.keys()])).toEqual([[], ['reroutedHelm'], ['reroutedHelm'], []]);

        // They all do already.
        expect(play('reroute', 'helm')).toBe(false);
    });

    it('doesn\'t change any system\'s power', () => {
        const { ship, play } = createShip('helm', 'science', 'tactical', 'helm');
        const power = () => ship.engineerState.systems.map(system => system.power);
        const before = power();

        play('reroute', 'tactical');
        expect(power()).toEqual(before);
    });

    it('is used up by a damaged reactor card, which feeds nothing', () => {
        const { ship, play, drawReactorCards, handSizes } = createShip('helm');
        const card = ship.reactorState.deck[0];
        card.addTrait('damaged', ExtraTraitType.Normal);

        play('reroute', 'tactical');
        drawReactorCards(1);

        expect(handSizes()).toEqual({ helm: 0, science: 0, tactical: 0 });
        expect([...card.extraTraits.keys()]).toEqual(['damaged']);
    });

    it('is reflected in when each system next draws, and which tile says it\'s next', () => {
        const { ship, tile, play } = createShip('helm', 'science', 'helm', 'science', 'helm');
        const before = ship.reactorState.getDrawTimeForSystemCard('tactical')!;

        play('reroute', 'tactical');

        expect(ship.reactorState.getDrawTimeForSystemCard('tactical')).toBeLessThan(before);
        expect(tile('tactical').generating).toBe(true);
        expect(tile('helm').generating).toBe(false);
    });

    it('doesn\'t outlast the encounter', () => {
        const { ship, play } = createShip('helm', 'science');
        play('reroute', 'tactical');

        ship.cleanupAfterEncounter();
        expect([...ship.reactorState.deck].flatMap(card => [...card.extraTraits.keys()])).toEqual([]);
    });
});

describe('Split Feed', () => {
    it('gives a system a draw from each of the next 4 reactor cards, on top of the systems they\'re for', () => {
        const { play, drawReactorCards, handSizes } = createShip('helm', 'science', 'helm', 'tactical');
        expect(cardDefinitions.splitFeed).toMatchObject({ rarity: 'uncommon', targetType: 'system', system: 'engineer', parameters: { cost: 2, cards: 4, feedback: 1 } });

        expect(play('splitFeed', 'tactical')).toBe(true);
        drawEach(drawReactorCards, 4);
        expect(handSizes()).toEqual({ helm: 2, science: 1, tactical: 5 });
    });

    it('leaves Feedback on the engineer, not the target, which damages the engineer each time it draws', () => {
        const { ship, tile, play, drawReactorCards } = createShip('helm', 'engineer');
        const health = ship.engineerState.health;

        play('splitFeed', 'tactical');
        expect(tile('engineer').getEffectLevel('feedback')).toBe(1);
        expect(tile('tactical').hasEffect('feedback')).toBe(false);

        drawReactorCards(1);
        expect(ship.engineerState.health).toBe(health);
        drawReactorCards(1);
        expect(ship.engineerState.health).toBe(health - 1);
    });

    it('adds up, and starts the Feedback\'s time over', () => {
        const { state, tile, play } = createShip('helm');
        play('splitFeed', 'tactical');
        const endTime = tile('engineer').effects.find(effect => effect.type === 'feedback')!.progress!.endTime;

        state.currentTime += 1_000;
        play('splitFeed', 'helm');

        expect(tile('engineer').getEffectLevel('feedback')).toBe(2);
        expect(tile('engineer').effects.find(effect => effect.type === 'feedback')!.progress!.endTime).toBe(endTime + 1_000);
    });

    it('works alongside a Reroute, which can also keep the engineer from drawing', () => {
        const { ship, play, drawReactorCards, handSizes } = createShip('engineer', 'helm');
        const health = ship.engineerState.health;

        play('splitFeed', 'science');
        play('reroute', 'tactical');
        expect(getSystemsFedBy(ship.reactorState.deck[0])).toEqual(['tactical', 'science']);

        drawEach(drawReactorCards, 2);
        expect(handSizes()).toEqual({ helm: 0, science: 2, tactical: 2 });
        expect(ship.engineerState.health).toBe(health);
    });
});

describe('Flood', () => {
    it('has a system draw until its hand is full, and leaves Feedback on the engineer', () => {
        const { ship, tile, play, handSizes } = createShip();
        expect(cardDefinitions.flood).toMatchObject({ rarity: 'uncommon', targetType: 'system', system: 'engineer', parameters: { cost: 2, feedback: 1 } });
        ship.tacticalState.drawFromTop(2);
        const health = ship.engineerState.health;

        expect(play('flood', 'tactical')).toBe(true);
        expect(handSizes()).toEqual({ helm: 0, science: 0, tactical: ship.tacticalState.maxHandSize });
        expect(tile('engineer').getEffectLevel('feedback')).toBe(1);
        expect(tile('tactical').hasEffect('feedback')).toBe(false);

        expect(ship.engineerState.health).toBe(health);
        ship.engineerState.scheduledDraw.invoke();
        expect(ship.engineerState.health).toBe(health - 1);
    });

    it('can\'t be played on a system with a full hand, or one that doesn\'t keep a hand, and then leaves no Feedback', () => {
        const { ship, tile, play } = createShip();
        ship.tacticalState.drawFromTop(ship.tacticalState.maxHandSize);

        expect(play('flood', 'tactical')).toBe(false);
        expect(play('flood', 'hull')).toBe(false);
        expect(play('flood', 'reactor')).toBe(false);
        expect(tile('engineer').hasEffect('feedback')).toBe(false);
    });

    it('doesn\'t set off its own Feedback when the engineer is the one that draws', () => {
        const { ship, tile, play } = createShip();
        const health = ship.engineerState.health;

        expect(play('flood', 'engineer')).toBe(true);
        expect(ship.engineerState.health).toBe(health);
        expect(tile('engineer').getEffectLevel('feedback')).toBe(1);
    });
});

describe('Expedite', () => {
    it('makes the chosen card the next its system draws', () => {
        const { ship, play } = createShip();
        const chosen = ship.tacticalState.deck[3];
        const others = [...ship.tacticalState.deck].filter(card => card !== chosen);

        expect(play('expedite', `tactical:${chosen.id}`)).toBe(true);
        expect([...ship.tacticalState.deck]).toEqual([chosen, ...others]);

        ship.tacticalState.scheduledDraw.invoke();
        expect(ship.tacticalState.hand.includes(chosen)).toBe(true);
    });

    it('needs a working card that\'s still in that system\'s deck, and isn\'t next already', () => {
        const { ship, play } = createShip();
        const [next, damaged, drawn] = ship.tacticalState.deck;
        damaged.addTrait('damaged', ExtraTraitType.Normal);

        expect(play('expedite', `tactical:${next.id}`)).toBe(false);
        expect(play('expedite', `tactical:${damaged.id}`)).toBe(false);
        expect(play('expedite', 'tactical')).toBe(false);
        expect(play('expedite', 'tactical:9999')).toBe(false);

        // It was drawn while the engineer was choosing.
        ship.tacticalState.deck.splice(2, 1);
        ship.tacticalState.addCardToHand(drawn);
        expect(play('expedite', `tactical:${drawn.id}`)).toBe(false);
        expect(ship.tacticalState.hand.includes(drawn)).toBe(true);
    });

    it('can choose which system the reactor feeds next', () => {
        const { ship, tile, play } = createShip('helm', 'science', 'tactical');

        expect(play('expedite', `reactor:${ship.reactorState.deck[2].id}`)).toBe(true);
        expect(tile('tactical').generating).toBe(true);
    });

    it('doesn\'t change the deck\'s order for the next encounter', () => {
        const { ship, play } = createShip();
        ship.cleanupAfterEncounter();
        const order = [...ship.tacticalState.deck].map(card => card.id);

        play('expedite', `tactical:${order[4]}`);
        ship.cleanupAfterEncounter();
        expect([...ship.tacticalState.deck].map(card => card.id)).toEqual(order);
    });

    it('clears the mark of a damaged card on top of the deck, when a working one goes above it', () => {
        const { ship, tile, play } = createShip();
        ship.tacticalState.deck[1].addTrait('damaged', ExtraTraitType.Normal);
        ship.tacticalState.drawFromTop(1);
        expect(tile('tactical').hasEffect('damagedCard')).toBe(true);

        play('expedite', `tactical:${ship.tacticalState.deck[2].id}`);
        expect(tile('tactical').hasEffect('damagedCard')).toBe(false);
    });
});

describe('Manual Override', () => {
    it('has the reactor give the engineer Expedite rather than Aux Power, until it\'s played again', () => {
        const { ship, play } = createShip();
        const dealt = () => {
            ship.engineerState.discard(ship.engineerState.hand.length);
            ship.reactorState.scheduledDraw.invoke();
            return ship.engineerState.hand.map(card => card.type);
        };
        expect(cardDefinitions.manualOverride).toMatchObject({ rarity: 'rare', targetType: 'no-target', parameters: { cost: 2 } });
        expect(dealt()).toEqual(['auxPower']);

        expect(play('manualOverride')).toBe(true);
        expect(dealt()).toEqual(['expedite']);

        // Only one at a time.
        ship.reactorState.scheduledDraw.invoke();
        expect(ship.engineerState.hand).toHaveLength(1);

        expect(play('manualOverride')).toBe(true);
        expect(dealt()).toEqual(['auxPower']);
    });

    it('stays on the reactor when its other effects are shunted', () => {
        const { tile, play } = createShip();
        play('manualOverride');

        play('shunt', 'reactor');
        expect(tile('reactor').hasEffect('manualOverride')).toBe(true);
    });
});

describe('the Dispatch cards', () => {
    it('are sold to the engineer, other than Expedite, which only the reactor gives', () => {
        const shop = getShopCardTypes('engineer');
        expect(shop).toEqual(expect.arrayContaining(['reroute', 'splitFeed', 'flood', 'manualOverride']));
        expect(shop).not.toContain('expedite');
    });
});
