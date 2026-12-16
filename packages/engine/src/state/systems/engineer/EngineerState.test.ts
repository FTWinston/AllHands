import { ClockTimer } from '@colyseus/timer';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { CardState } from 'src/state/CardState';
import { GameState } from 'src/state/GameState';
import { PlayerShip } from 'src/state/PlayerShip';
import { Ship } from 'src/state/Ship';
import { shipSetup, setupGameRoom } from 'src/testUtils';
import { describe, it, expect, beforeEach, vi } from 'vitest';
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
