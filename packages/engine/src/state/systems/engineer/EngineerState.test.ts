import { ClockTimer } from '@colyseus/timer';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { SystemEffectDefinition } from 'common-data/features/ships/types/SystemEffectDefinition';
import { systemEffectDefinitions, SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { getSystemsFedBy } from 'src/cards/reactorFeed';
import { getSystemEffectDefinition } from 'src/effects/getEngineSystemEffectDefinition';
import { CardState } from 'src/state/CardState';
import { GameState } from 'src/state/GameState';
import { PlayerShip } from 'src/state/PlayerShip';
import { Ship } from 'src/state/Ship';
import { shipSetup, setupGameRoom } from 'src/testUtils';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { generationDurationByReactorPower } from '../ReactorState';

const rooms = setupGameRoom();
const defaultSetup = shipSetup(undefined);

function createTestShip(currentTime = 0) {
    const gameState = rooms.createState();
    const clock = rooms.getClock();
    clock.currentTime = currentTime;
    gameState.currentTime = currentTime;
    const ship = new PlayerShip(gameState, defaultSetup);
    gameState.add(ship);
    return { ship, gameState, clock };
}

/**
 * Collect the names of systems that receive a generate.trigger() call,
 * by spying on each crew system's generate.trigger method.
 */
function spyOnGeneration(ship: PlayerShip) {
    const generated: string[] = [];

    for (const tile of ship.engineerState.systems) {
        vi.spyOn(tile.systemState.scheduledDraw, 'invoke').mockImplementation(() => {
            generated.push(tile.system);
            return true;
        });
    }

    return generated;
}

/**
 * Advance time and call update, stepping through in increments to
 * ensure cooldown completions are properly processed.
 */
function advanceTime(gameState: GameState, clock: ClockTimer, ship: Ship, ms: number, step = 100) {
    const targetTime = clock.currentTime + ms;
    while (clock.currentTime < targetTime) {
        clock.currentTime = Math.min(clock.currentTime + step, targetTime);
        gameState.currentTime = clock.currentTime;
        ship.tick(step, clock.currentTime);
    }
}

// generationSequence = [0, 2, 4, 5, 3, 1]
// systems indices: 0=hull, 1=reactor, 2=helm, 3=science, 4=tactical, 5=engineer
//
// So sequence of systems by name: hull, helm, tactical, engineer, science, reactor.

const defaultReactorPower = defaultSetup.reactor.cards.filter(card => card === 'reactorPowerReactor').length;
/** Per-system generation duration at the reactor power level used in tests. */
const slotDuration = generationDurationByReactorPower[defaultReactorPower];

describe('EngineerState generation priority', () => {
    let ship: PlayerShip;
    let gameState: GameState;
    let clock: ClockTimer;

    beforeEach(() => {
        const ctx = createTestShip(0);
        ship = ctx.ship;
        gameState = ctx.gameState;
        clock = ctx.clock;
    });

    describe('normal generation (no priority)', () => {
        it('should generate for each system in sequence order', () => {
            const generated = spyOnGeneration(ship);

            // First call at t=0 starts hull generation (no trigger yet).
            ship.tick(0, 0);
            expect(generated).toEqual([]);

            advanceTime(gameState, clock, ship, slotDuration);
            expect(generated).toEqual(['hull']);

            advanceTime(gameState, clock, ship, slotDuration);
            expect(generated).toEqual(['hull', 'helm']);

            // Complete the rest of the cycle.
            advanceTime(gameState, clock, ship, slotDuration);
            expect(generated).toEqual(['hull', 'helm', 'tactical']);

            advanceTime(gameState, clock, ship, slotDuration);
            expect(generated).toEqual(['hull', 'helm', 'tactical', 'engineer']);

            advanceTime(gameState, clock, ship, slotDuration);
            expect(generated).toEqual(['hull', 'helm', 'tactical', 'engineer', 'science']);

            advanceTime(gameState, clock, ship, slotDuration);
            expect(generated).toEqual(['hull', 'helm', 'tactical', 'engineer', 'science', 'reactor']);
        });
    });

    describe('with damaged reactor cards', () => {
        const generatingSystems = () => ship.engineerState.systems.filter(tile => tile.generating).map(tile => tile.system);

        it('says nothing is next when the next card is damaged, and expects its system to draw from a later one, until it\'s repaired', () => {
            ship.reactorState.adjustHealth(-1);
            const damaged = ship.reactorState.deck.find(card => card.isDamaged)!;
            const [system] = getSystemsFedBy(damaged);
            ship.reactorState.moveToTopOfDeck(damaged.id);
            ship.updateCardGeneration();

            const laterIndex = ship.reactorState.deck.findIndex(card => card !== damaged && getSystemsFedBy(card).includes(system));
            const drawDuration = generationDurationByReactorPower[ship.reactorState.powerLevel];
            expect(generatingSystems()).toEqual([]);
            expect(ship.reactorState.getDrawTimeForSystemCard(system)).toBe(drawDuration * (laterIndex + 1));

            ship.reactorState.adjustHealth(1);
            expect(generatingSystems()).toEqual([system]);
            expect(ship.reactorState.getDrawTimeForSystemCard(system)).toBe(generationDurationByReactorPower[ship.reactorState.powerLevel]);
        });

        it('updates each crew member\'s countdown as cards are damaged and repaired, and has none while no working card feeds them', () => {
            const crewSystems = [ship.helmState, ship.scienceState, ship.tacticalState, ship.engineerState];
            const countdownEnds = () => crewSystems.map(system => system.cardGeneration?.endTime ?? null);
            const drawTimes = () => crewSystems.map(system => ship.reactorState.getDrawTimeForSystemCard(system.system));

            ship.reactorState.adjustHealth(-9);
            expect(countdownEnds()).toEqual(drawTimes());

            ship.reactorState.adjustHealth(-ship.reactorState.health);
            expect(countdownEnds()).toEqual([null, null, null, null]);
            expect(generatingSystems()).toEqual([]);

            ship.reactorState.adjustHealth(ship.reactorState.maxHealth);
            expect(countdownEnds()).toEqual(drawTimes());
            expect(countdownEnds()).not.toContain(null);
        });
    });
});

describe('EngineerState effects that act every so often', () => {
    /** Puts an effect on a system, and says when it has acted since, in ms. */
    function addTickingEffect(type: SystemEffectType, system: ShipSystem) {
        const { ship, gameState, clock } = createTestShip();
        const tile = ship.engineerState.getTile(system);
        const times: number[] = [];
        vi.spyOn(getSystemEffectDefinition(type), 'tick').mockImplementation(() => {
            times.push(gameState.currentTime);
        });
        tile.addEffect(type);
        return { ship, tile, times, wait: (ms: number, step?: number) => advanceTime(gameState, clock, ship, ms, step) };
    }

    afterEach(() => {
        vi.restoreAllMocks();
    });

    /** Lengths of a game tick, in ms: the usual one, some that don't go evenly into any effect's interval, and some so long that an effect acts more than once in one, or ends partway through one. */
    const tickLengths = [50, 53, 1000 / 60, 100, 2_300, 5_000, 20_000];

    const timedEffects = [
        ['irradiated', 'tactical', 4],
        ['paintingTarget', 'tactical', 4],
        ['halfLife', 'tactical', 120],
    ] as const;

    it('covers every such effect that ends by itself', () => {
        const types = Object.entries(systemEffectDefinitions as Record<string, SystemEffectDefinition>)
            .filter(([, { duration, tickInterval }]) => duration && tickInterval)
            .map(([type]) => type);
        expect(types.sort()).toEqual(timedEffects.map(([type]) => type).sort());
    });

    it.each(timedEffects.flatMap(effect => tickLengths.map(tickLength => [...effect, tickLength] as const)))('%s on %s acts %i times before it ends, with ticks of %fms', (type, system, count, tickLength) => {
        const { tile, times, wait } = addTickingEffect(type, system);

        wait(60_000, tickLength);

        expect(times).toHaveLength(count);
        expect(tile.hasEffect(type)).toBe(false);
    });

    it.each([50, 53, 1000 / 60, 7_000])('keeps to its interval, however late each tick of %fms is', (tickLength) => {
        const { times, wait } = addTickingEffect('runningQuiet', 'tactical');
        const interval = systemEffectDefinitions.runningQuiet.tickInterval;

        wait(interval * 20, tickLength);

        expect(times).toHaveLength(20);
        times.forEach((time, index) => {
            const lateness = time - interval * (index + 1);
            expect(lateness).toBeGreaterThanOrEqual(0);
            expect(lateness).toBeLessThan(tickLength);
        });
    });

    it('doesn\'t act once more when it\'s removed early', () => {
        const { tile, times, wait } = addTickingEffect('irradiated', 'tactical');

        wait(7_950, 50);
        tile.removeEffect('irradiated', 'early');
        wait(5_000, 50);

        expect(times).toEqual([2_000, 4_000, 6_000]);
    });

    it('stops acting as soon as one of its ticks ends it', () => {
        const { tile, times, wait } = addTickingEffect('redlining', 'tactical');
        vi.spyOn(getSystemEffectDefinition('redlining'), 'tick').mockImplementation((system) => {
            times.push(0);
            system.removeEffect('redlining', 'early');
        });

        wait(60_000, 60_000);

        expect(times).toHaveLength(1);
        expect(tile.hasEffect('redlining')).toBe(false);
    });
});

describe('EngineerState repair meter', () => {
    it('takes a card, expendable or not, unless it is priority', () => {
        const { ship } = createTestShip();
        const engineer = ship.engineerState;
        engineer.adjustPowerLevel(engineer.maxPowerLevel);

        /** Whether the repair meter takes a card that has gained this trait. */
        const takes = (trait?: CardTrait) => {
            engineer.repairCapacity = 0;
            const card = new CardState(ship.getCardId(), 'sustain');
            if (trait) {
                card.addTrait(trait, ExtraTraitType.Normal);
            }
            engineer.addCardToHand(card);

            const played = engineer.playCard(card.id, 'sustain', 'system', 'repair') !== null;
            expect(engineer.repairCapacity > 0).toBe(played);
            expect(engineer.hand.includes(card)).toBe(!played);
            return played;
        };

        expect(takes()).toBe(true);
        expect(takes('expendable')).toBe(true);
        expect(takes('priority')).toBe(false);
    });

    it('gains as much as each card costs, up to its maximum, and refuses one that is free', () => {
        const { ship } = createTestShip();
        const engineer = ship.engineerState;
        engineer.adjustPowerLevel(engineer.maxPowerLevel);

        /** Spends a card on an empty repair meter, and returns how much that adds. */
        const spend = (cardType: CardType) => {
            engineer.repairCapacity = 0;
            const card = new CardState(ship.getCardId(), cardType);
            engineer.addCardToHand(card);
            engineer.playCard(card.id, cardType, 'system', 'repair');
            return engineer.repairCapacity;
        };

        expect(spend('trickleCharge')).toBe(1);
        expect(spend('sustain')).toBe(2);
        expect(spend('swapSystems')).toBe(3); // A choice card
        expect(spend('relocateSystem')).toBe(5);

        expect(spend('auxPower')).toBe(0);
        expect(engineer.hand.some(card => card.type === 'auxPower')).toBe(true);

        engineer.repairCapacity = engineer.maxRepairCapacity - 1;
        const card = new CardState(ship.getCardId(), 'sustain');
        engineer.addCardToHand(card);
        engineer.playCard(card.id, 'sustain', 'system', 'repair');
        expect(engineer.repairCapacity).toBe(engineer.maxRepairCapacity);
    });
});
