import { calculateMotionPath } from 'common-data/features/cards/utils/calculateMotionPath';
import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { evasivePatternDuration, calculatePatternPath } from 'common-data/features/cards/utils/evasivePatterns';
import { getCardRarity } from 'common-data/features/cards/utils/getCardRarity';
import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { getDefaultSystemSide, getSideAspect } from 'common-data/features/ships/types/SystemSide';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { interpolatePosition } from 'common-data/features/space/utils/interpolate';
import { vulnerabilityFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import { clampAngle, determineAngle } from 'common-data/features/space/utils/vectors';
import { getCardEvaluator } from 'engine/ai/evaluators';
import { getCardDefinition } from 'engine/cards/getEngineCardDefinition';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { MotionKeyframe } from 'engine/state/MotionKeyframe';
import { PlayerShip } from 'engine/state/PlayerShip';
import { momentumDecayInterval as engineMomentumDecayInterval, momentumWindow as engineMomentumWindow } from 'engine/state/systems/HelmState';
import { setupGameRoom, shipSetup } from 'engine/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { momentumDecayInterval, momentumWindow } from './effects/helmEffects.shared';
import type { WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import type { EngineWeaponSlotCardDefinition } from 'engine/cards/EngineCardDefinition';
import type { GameObject } from 'engine/state/GameObject';

const rooms = setupGameRoom();

/**
 * Sets the helm's power to the given cost, so that a card of that cost has none to spare to speed it up, and is flown at the speed it says.
 * Expects the helm's power not to be held above or below its limits (as `createShip` leaves it).
 */
function leaveNoPowerToSpare(helm: { powerLevel: number; adjustPowerLevel: (adjustment: number) => void }, cost: number) {
    helm.adjustPowerLevel(cost - helm.powerLevel);
}

/** A ship at the origin, facing +x, with full helm power, an empty helm hand and a ten-card hull, and another ship 10 units ahead of it. */
function createShip() {
    const state = rooms.createState();
    const { appearance: _a, faction: _f, ...setup } = shipSetup(undefined, 0, 0);
    setup.hull = { ...setup.hull, cards: new Array<'hullBare'>(10).fill('hullBare') };
    const ship = new PlayerShip(state, setup);
    state.add(ship);
    ship.startEncounter();

    const { appearance: _a2, faction: _f2, ...otherSetup } = shipSetup(undefined, 10, 0);
    const other = new PlayerShip(state, otherSetup);
    state.add(other);
    other.startEncounter();

    const helm = ship.helmState;
    helm.adjustPowerLevel(5 - helm.powerLevel);

    /** Puts a card of the given type into the helm's hand and plays it, at a location if one is given. Says whether it was played. */
    const play = (type: CardType, location?: string, playedType: CardType = type) => {
        const card = new CardState(ship.getCardId(), type);
        helm.addCardToHand(card);
        const played = helm.playCard(card.id, playedType, location === undefined ? 'no-target' : 'location', location ?? '') !== null;
        return { card, played };
    };
    const run = (duration: number) => {
        for (let t = 0; t < duration; t += 100) {
            state.tick(100);
        }
    };
    const runUntilManeuverEnds = () => {
        while (helm.activeManeuver) {
            state.tick(100);
        }
    };
    const maneuverDuration = () => helm.activeManeuver!.endTime - helm.activeManeuver!.startTime;
    const effectLevel = (system: 'helm' | 'hull', type: string) => ship.getSystem(system).getEffects().find(effect => effect.type === type)?.level ?? 0;
    const momentum = () => effectLevel('helm', 'momentum');
    /** The chance that a shot from one ship's weapon would hit the other, for a weapon with no accuracy of its own. */
    const accuracy = (from: PlayerShip, target: PlayerShip) => (from.tacticalState as unknown as { determineAccuracy: (target: GameObject, subTarget: undefined, weaponAccuracy: number) => number })
        .determineAccuracy(target, undefined, 0);

    return { state, ship, other, helm, play, run, runUntilManeuverEnds, maneuverDuration, effectLevel, momentum, accuracy };
}

describe('Pivot', () => {
    it('turns on the spot to face the point, twice as fast as Slow & Steady turns', () => {
        const { state, ship, helm, play, maneuverDuration } = createShip();
        leaveNoPowerToSpare(helm, 1);
        expect(cardDefinitions.pivot).toMatchObject({ targetType: 'location', system: 'helm', baseSpeed: 0, baseRotationSpeed: 1.8 });

        // A quarter turn, to face down the screen, in about 1.1 seconds (half of 4 seconds a half turn, at 1.8 times that speed).
        expect(play('pivot', '0,6').played).toBe(true);
        expect(maneuverDuration()).toBeCloseTo(2000 / 1.8);
        state.tick(1200);
        const end = ship.getPosition(state.currentTime);
        expect(end.x).toBeCloseTo(0);
        expect(end.y).toBeCloseTo(0);
        expect(end.angle).toBeCloseTo(-Math.PI / 2);
    });
});

describe('Burn', () => {
    it('flies straight to the target at speed, and adds 2 Momentum', () => {
        const { state, ship, helm, play, momentum, maneuverDuration, runUntilManeuverEnds } = createShip();
        leaveNoPowerToSpare(helm, 2);
        expect(cardDefinitions.burn).toMatchObject({ targetType: 'location', system: 'helm', baseSpeed: 1.5, parameters: { cost: 2, evasion: 10, momentum: 2 } });

        const { card, played } = play('burn', '6,0');
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(maneuverDuration()).toBeCloseTo(4000);
        expect(momentum()).toBe(2);
        // The card's own 10, and 3 for each of the 2 levels of Momentum it gave.
        expect(helm.evasion).toBe(16);

        runUntilManeuverEnds();
        const position = ship.getPosition(state.currentTime);
        expect(position.x).toBeCloseTo(6);
        expect(position.y).toBeCloseTo(0);
        expect(helm.deck.includes(card)).toBe(true);
    });

    it('gains nothing if it cannot be played', () => {
        const { play, momentum } = createShip();

        // Too close.
        expect(play('burn', '1,0').played).toBe(false);
        expect(momentum()).toBe(0);
    });

    it('makes the next maneuver faster', () => {
        const { helm, play, maneuverDuration, runUntilManeuverEnds, momentum } = createShip();
        leaveNoPowerToSpare(helm, 2);

        play('burn', '6,0');
        runUntilManeuverEnds();

        // Following straight on adds a third level, but this maneuver is flown with the two that the first one gave.
        expect(play('burn', '12,0').played).toBe(true);
        expect(maneuverDuration()).toBeCloseTo(4000 / 1.2);
        expect(momentum()).toBe(5);
    });
});

describe('Thruster Kick', () => {
    it('is a cheap common card that hops quickly to a point ahead, turning as it goes, and gains a level of Momentum', () => {
        const { state, ship, helm, play, maneuverDuration, momentum } = createShip();
        leaveNoPowerToSpare(helm, 1);
        expect(cardDefinitions.thrusterKick).toMatchObject({
            targetType: 'location', system: 'helm', baseSpeed: 2.25, minDistance: 4, maxDistance: 8, maxBearing: Math.PI / 3, turnWhileMoving: Math.PI / 3,
            parameters: { cost: 1, evasion: 10, momentum: 1 },
        });
        expect(cardDefinitions.thrusterKick).not.toHaveProperty('rarity');
        expect(getCardDefinition('thrusterKick').synergy).toEqual({ provides: ['momentum'] });

        // 30 degrees off to the left, 6 units away: it sets off straight away, and gets there in under 3 seconds.
        const target = { x: 6 * Math.cos(Math.PI / 6), y: -6 * Math.sin(Math.PI / 6) };
        expect(play('thrusterKick', `${target.x},${target.y}`).played).toBe(true);
        expect(maneuverDuration()).toBeCloseTo(6 / 2.25 * 1000);
        expect(helm.evasion).toBe(10 + 3);
        expect(momentum()).toBe(1);

        state.tick(100);
        expect(ship.getPosition(state.currentTime).x).toBeGreaterThan(0.01);
    });

    it('can only go 4 to 8 units, within 60 degrees of the way the ship faces', () => {
        const { helm, play } = createShip();

        expect(play('thrusterKick', '3,0').played).toBe(false);
        expect(play('thrusterKick', '9,0').played).toBe(false);
        expect(play('thrusterKick', '0,6').played).toBe(false);
        // 65 degrees off to the right is too far round, but 55 degrees isn't.
        const at = (degrees: number) => `${6 * Math.cos(degrees * Math.PI / 180)},${6 * Math.sin(degrees * Math.PI / 180)}`;
        expect(play('thrusterKick', at(65)).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
        expect(play('thrusterKick', at(55)).played).toBe(true);
    });
});

describe('Punch It', () => {
    it('races to a point ahead, turning as it goes rather than on the spot, at 2 units a second with no Momentum', () => {
        const { state, ship, helm, play, maneuverDuration, momentum } = createShip();
        leaveNoPowerToSpare(helm, 2);
        expect(cardDefinitions.punchIt).toMatchObject({
            targetType: 'location', system: 'helm', baseSpeed: 2, maxBearing: Math.PI / 4, turnWhileMoving: Math.PI / 4,
            parameters: { cost: 2, evasion: 10, speedPerMomentum: 25, evasionPerMomentum: 8 },
        });

        // 30 degrees off to the left: it sets off straight away, without turning first, and ends facing the way it went.
        const target = { x: 8 * Math.cos(Math.PI / 6), y: -8 * Math.sin(Math.PI / 6) };
        expect(play('punchIt', `${target.x},${target.y}`).played).toBe(true);
        expect(maneuverDuration()).toBeCloseTo(4000);
        expect(helm.evasion).toBe(10);
        expect(momentum()).toBe(0);

        const path = motionPath(ship);
        // The first keyframe after the one the maneuver starts from (the ship keeps the keyframe it was at, ahead of the new ones).
        const firstMove = path.find(keyframe => keyframe.time > 0)!;
        expect(firstMove.x).toBeGreaterThan(0.01);
        expect(path[path.length - 1].angle).toBeCloseTo(Math.PI / 6);
        state.tick(100);
        expect(ship.getPosition(state.currentTime).angle).toBeLessThan(Math.PI / 6);
    });

    it('cannot be played on a point more than 45 degrees off the way the ship faces', () => {
        const { helm, play } = createShip();

        expect(play('punchIt', '0,6').played).toBe(false);
        expect(play('punchIt', '-6,0').played).toBe(false);
        expect(play('punchIt', '4,-5').played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
        expect(play('punchIt', '5,-4').played).toBe(true);
    });

    it('is faster and has more evasion for each level of Momentum, and spends it all', () => {
        const { helm, other, ship, play, run, maneuverDuration, momentum, accuracy, runUntilManeuverEnds } = createShip();
        leaveNoPowerToSpare(helm, 2);

        play('burn', '6,0');
        helm.adjustEffectLevel('momentum', 2);
        expect(momentum()).toBe(4);
        run(1000);

        // Momentum itself makes it 40% faster, and the card twice as fast again.
        const { card, played } = play('punchIt', '14,0');
        expect(played).toBe(true);
        const distance = 14 - ship.getPosition(helm.activeManeuver!.startTime).x;
        expect(maneuverDuration()).toBeCloseTo(distance / (2 * 1.4 * 2) * 1000);
        // The card's 10 and 8 for each of the 4 levels it had, with none left over.
        expect(helm.evasion).toBe(10 + 4 * 8);
        expect(accuracy(other, ship)).toBe(100 - 42);
        expect(momentum()).toBe(0);

        // The card goes back to what it was once it has been flown.
        runUntilManeuverEnds();
        expect(card.getParameter('evasion')).toBe(10);
        expect(helm.evasion).toBe(0);
    });
});

describe('Momentum', () => {
    it('is described with the same decay time as the engine uses', () => {
        expect(momentumDecayInterval).toBe(engineMomentumDecayInterval);
    });

    it('is described with the same follow-on window as the engine uses', () => {
        expect(momentumWindow).toBe(engineMomentumWindow);
    });
});

describe('Spending Momentum', () => {
    /** A ship flying along x with the given Momentum, and a raider well off to one side, with a full deck and an empty hand, so that any card drawn shows. */
    function createSpendingShip(level: number) {
        const world = createRelativeWorld();
        const { helm, play, runShip } = world;
        world.addRaider(0, -20);

        play('burn', '20,0');
        helm.adjustEffectLevel('momentum', level - 2);
        runShip(1000);
        helm.hand.splice(0, helm.hand.length);
        for (let index = 0; index < 5; index++) {
            helm.deck.push(new CardState(world.ship.getCardId(), 'strafe'));
        }
        return world;
    }

    it('draws a card for each level when punchIt spends it', () => {
        const { helm, play, momentum } = createSpendingShip(4);

        const { card, played } = play('punchIt', '14,0');
        expect(played).toBe(true);
        expect(momentum()).toBe(0);
        expect(helm.hand).toHaveLength(4);
        expect(helm.hand).not.toContain(card);
    });

    it.each([
        ['drift', '6,3'],
        ['juke', undefined],
    ] as const)('draws a card when %s spends it', (type, location) => {
        const { helm, play, momentum } = createSpendingShip(4);

        const { card, played } = play(type, location);
        expect(played).toBe(true);
        expect(momentum()).toBeLessThan(4);
        // The card played is flown, not held: the one card in the hand is the one drawn.
        expect(helm.hand).toHaveLength(1);
        expect(helm.hand[0]).not.toBe(card);
    });

    it('draws nothing when there was no Momentum to spend', () => {
        const { helm, play, momentum } = createRelativeWorld();
        helm.hand.splice(0, helm.hand.length);
        helm.deck.push(new CardState(helm.getShip().getCardId(), 'strafe'));
        expect(momentum()).toBe(0);

        expect(play('punchIt', '6,0').played).toBe(true);
        expect(helm.hand).toHaveLength(0);
    });
});

describe('Drift', () => {
    it('is an uncommon helm card that wants Momentum', () => {
        expect(cardDefinitions.drift).toMatchObject({
            targetType: 'location',
            system: 'helm',
            rarity: 'uncommon',
            parameters: { cost: 2, distancePerMomentum: 1.5, evasionPerMomentum: 8 },
        });
        expect(getCardDefinition('drift').synergy).toEqual({ wants: ['momentum'] });
    });

    it('cannot be played with no Momentum, or while the ship is not moving', () => {
        const { helm, play, momentum } = createShip();

        // Still, with Momentum.
        helm.adjustEffectLevel('momentum', 3);
        expect(play('drift', '5,3').played).toBe(false);
        expect(momentum()).toBe(3);
        expect(helm.activeManeuver).toBeNull();

        // Moving, with none.
        helm.removeEffect('momentum', 'early');
        play('slowAndSteady', '8,0');
        expect(momentum()).toBe(0);
        expect(play('drift', '5,3').played).toBe(false);
        expect(helm.activeManeuver!.card.type).toBe('slowAndSteady');
    });

    it('slides on the way the ship was going for 1.5 units per level, stopping there facing the point, and spends all the Momentum', () => {
        const { state, ship, helm, play, run, runUntilManeuverEnds, momentum } = createShip();
        leaveNoPowerToSpare(helm, 2);

        // Flying along +x, with 4 levels (the second one starts it, so it gives none of its own).
        play('burn', '20,0');
        helm.adjustEffectLevel('momentum', 2);
        expect(momentum()).toBe(4);
        run(2000);
        const before = ship.getPosition(state.currentTime);
        expect(before.x).toBeGreaterThan(1);

        // Facing the point at the ship's side, which it passes by while sliding.
        const { card, played } = play('drift', `${before.x + 6},-4`);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(momentum()).toBe(0);
        expect(helm.maneuverSpeedMultiplier).toBe(1);

        runUntilManeuverEnds();
        const after = ship.getPosition(state.currentTime);
        expect(after.x).toBeCloseTo(before.x + 4 * 1.5, 1);
        expect(after.y).toBeCloseTo(0, 1);
        // It faces the point from where it stopped: ahead and to the right.
        expect(after.angle).toBeCloseTo(determineAngle(after, { x: before.x + 6, y: -4 }));
        expect(card.getParameter('evasion')).toBe(0);
    });

    it('slows steadily to a stop, never going backwards', () => {
        const { state, ship, helm, play, run } = createShip();

        play('burn', '20,0');
        helm.adjustEffectLevel('momentum', 1);
        run(2000);
        play('drift', '30,0');

        let lastX = ship.getPosition(state.currentTime).x;
        let lastStep = Infinity;
        while (helm.activeManeuver) {
            state.tick(100);
            const x = ship.getPosition(state.currentTime).x;
            expect(x).toBeGreaterThanOrEqual(lastX - 1e-9);
            // Each step covers no more ground than the one before.
            expect(x - lastX).toBeLessThanOrEqual(lastStep + 0.05);
            lastStep = x - lastX;
            lastX = x;
        }
    });

    it('makes the ship harder to hit for each level of Momentum spent, for as long as it drifts', () => {
        const { state, ship, other, helm, play, run, accuracy, runUntilManeuverEnds } = createShip();

        play('burn', '20,0');
        helm.adjustEffectLevel('momentum', 1);
        run(2000);
        const { card } = play('drift', '30,0');

        // 3 levels spent, at 8 each, and no Momentum is left to add to it.
        expect(card.getParameter('evasion')).toBe(3 * 8);
        expect(helm.evasion).toBe(3 * 8);
        expect(accuracy(other, ship)).toBe(100 - 24);

        runUntilManeuverEnds();
        expect(state.currentTime).toBeGreaterThan(0);
        expect(card.getParameter('evasion')).toBe(0);
        expect(helm.evasion).toBe(0);
    });
});

describe('Evasive Pattern', () => {
    it('jinks in place for 5 seconds, hard to hit but with less accurate weapons', () => {
        const { state, ship, other, helm, play, run, effectLevel, accuracy } = createShip();
        expect(cardDefinitions.evasivePattern).toMatchObject({ targetType: 'no-target', system: 'helm', parameters: { cost: 2, evasion: 40, accuracyLoss: 25, duration: 5 } });

    /** Where each pattern ends, relative to where the ship started and which way it faced: forward, to the right, and the angle it turns clockwise (to the right) by. */
    const expectedEnds = {
        patternAlpha: { forward: 12, right: 0, turn: 0 },
        patternBeta: { forward: -2.5, right: -1, turn: Math.PI / 2 },
        patternGamma: { forward: -3, right: 9, turn: -Math.PI },
    } as const;

    /** How far two angles are apart, going the shortest way round. */
    const angleBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

    it('is a common choice of three patterns, each of which is as hard to hit as the card, and none of which is sold alone', () => {
        expect(cardDefinitions.evasiveManeuvers).toMatchObject({ targetType: 'choice', system: 'helm', cards: [...patterns], parameters: { cost: 2, evasion: 40 } });
        expect(getCardRarity('evasiveManeuvers')).toBe('common');
        expect(getShopCardTypes('helm')).toContain('evasiveManeuvers');

        for (const pattern of patterns) {
            expect(cardDefinitions[pattern]).toMatchObject({ targetType: 'no-target', system: 'helm', parameters: { cost: 2, evasion: 40, accuracyLoss: 25, duration: 8 } });
            expect(getShopCardTypes('helm')).not.toContain(pattern);
            expect(getCardDefinition(pattern)).not.toHaveProperty('aiEvaluator');
        }
        expect(getCardDefinition('evasiveManeuvers')).not.toHaveProperty('aiEvaluator');
        expect(getCardDefinition('evasiveManeuvers')).not.toHaveProperty('synergy');
    });

    for (const pattern of patterns) {
        it(`${pattern} flies for 8 seconds, ending where and facing as described, hard to hit but with less accurate weapons`, () => {
            const { state, ship, other, helm, play, run, effectLevel, accuracy } = createShip();
            const expected = expectedEnds[pattern];

            const { card, played } = play('evasiveManeuvers', undefined, pattern);
            expect(played).toBe(true);
            expect(helm.activeManeuver!.card).toBe(card);
            expect(card.type).toBe('evasiveManeuvers');
            expect(helm.hand.includes(card)).toBe(false);
            expect(helm.deck.includes(card)).toBe(false);
            expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(evasivePatternDuration);
            expect(helm.evasion).toBe(40);
            expect(effectLevel('helm', 'jinking')).toBe(25);
            expect(accuracy(other, ship)).toBe(60);
            expect(accuracy(ship, other)).toBe(75);

            // It flies smoothly, without jumping or spinning from one moment to the next, the whole way.
            let previous = ship.getPosition(state.currentTime);
            for (let t = 0; t < 7900; t += 100) {
                state.tick(100);
                const position = ship.getPosition(state.currentTime);
                expect(Math.hypot(position.x - previous.x, position.y - previous.y)).toBeLessThan(0.7);
                expect(angleBetween(position.angle, previous.angle)).toBeLessThan(1);
                previous = position;
            }
            expect(helm.activeManeuver).not.toBeNull();
            expect(effectLevel('helm', 'jinking')).toBe(25);

            // Then it ends, with the card back in the deck.
            run(200);
            expect(helm.activeManeuver).toBeNull();
            const end = ship.getPosition(state.currentTime);
            expect(end.x).toBeCloseTo(expected.forward, 1);
            expect(end.y).toBeCloseTo(expected.right, 1);

            // Positive angles turn left, as ships' angles do on the map.
            expect(angleBetween(end.angle, -expected.turn)).toBeLessThan(0.05);
            expect(helm.deck.filter(candidate => candidate === card)).toHaveLength(1);
            expect(effectLevel('helm', 'jinking')).toBe(0);
            expect(helm.evasion).toBe(0);
            expect(accuracy(other, ship)).toBe(100);
            expect(accuracy(ship, other)).toBe(100);
        });
    }

    it('has patterns that cross back over their own paths, end within 12 units of the start, and turn the way they should', () => {
        const start = { x: 0, y: 0, angle: 0 };
        const alpha = calculatePatternPath('patternAlpha', start);
        const beta = calculatePatternPath('patternBeta', start);
        const gamma = calculatePatternPath('patternGamma', start);

        /** Whether the line from a to b crosses the line from c to d. */
        const crosses = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, d: { x: number; y: number }) => {
            const side = (p: { x: number; y: number }, q: { x: number; y: number }, r: { x: number; y: number }) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
            return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
        };
        const selfCrossings = (path: { x: number; y: number }[]) => {
            let count = 0;
            for (let first = 0; first < path.length - 1; first++) {
                for (let second = first + 2; second < path.length - 1; second++) {
                    count += crosses(path[first], path[first + 1], path[second], path[second + 1]) ? 1 : 0;
                }
            }
            return count;
        };

        for (const path of [alpha, beta, gamma]) {
            expect(selfCrossings(path)).toBeGreaterThanOrEqual(1);
            const end = path[path.length - 1];
            expect(Math.hypot(end.x, end.y)).toBeLessThan(12.5);
            // Each gets well away from where it started at some point.
            expect(Math.max(...path.map(point => Math.hypot(point.x, point.y)))).toBeGreaterThan(8);
        }

        // Alpha turns right (clockwise, a decreasing angle) all the way, and only goes to the right (y increases to the right of a ship facing along x).
        for (let index = 1; index < alpha.length; index++) {
            expect(alpha[index].angle).toBeLessThanOrEqual(alpha[index - 1].angle + 1e-9);
        }
        expect(Math.min(...alpha.map(point => point.y))).toBeGreaterThan(-0.05);

        // Beta turns right to start with, and Gamma left.
        expect(beta[20].angle).toBeLessThan(-1);
        expect(gamma[20].angle).toBeGreaterThan(1);
        expect(gamma[gamma.length - 1].angle).toBeCloseTo(Math.PI);
    });

    it('flies relative to where the ship is and which way it faces', () => {
        const { state, ship, helm, play, runUntilManeuverEnds } = createShip();

        // Facing up the map, which is to the left of facing along the x axis.
        ship.setMotion(new MotionKeyframe(state.currentTime, 5, 5, Math.PI / 2));
        expect(play('evasiveManeuvers', undefined, 'patternBeta').played).toBe(true);
        runUntilManeuverEnds();

        // Right of up the map is along x, and ahead is up. Beta ends 2.5 behind and a unit to the left, facing right.
        const end = ship.getPosition(state.currentTime);
        expect(end.x).toBeCloseTo(5 - 1, 1);
        expect(end.y).toBeCloseTo(5 + 2.5, 1);
        expect(angleBetween(end.angle, 0)).toBeLessThan(0.05);
        expect(helm.activeManeuver).toBeNull();
    });

    it('keeps Momentum, as the ship never stops moving', () => {
        const { helm, play, run, momentum, runUntilManeuverEnds } = createShip();

        // Following on with it gains nothing, as it isn't a Momentum card, but the ship keeps what it had.
        play('burn', '6,0');
        runUntilManeuverEnds();
        expect(play('evasiveManeuvers', undefined, 'patternAlpha').played).toBe(true);
        expect(momentum()).toBe(2);

        run(7500);
        expect(helm.activeManeuver).not.toBeNull();
        expect(momentum()).toBe(2);
    });

    it('stops throwing the weapons off as soon as it is called off', () => {
        const { state, ship, other, helm, play, run, effectLevel, accuracy } = createShip();

        play('evasiveManeuvers', undefined, 'patternGamma');
        run(1000);
        expect(accuracy(ship, other)).toBe(75);
        helm.cancelActiveManeuver();
        state.tick(100);

        expect(helm.activeManeuver).toBeNull();
        expect(effectLevel('helm', 'jinking')).toBe(0);
        expect(accuracy(ship, other)).toBe(100);
    });
});

describe('Hold Steady', () => {
    it('stays put for 6 seconds with no evasion, and makes the weapons more accurate', () => {
        const { state, ship, other, helm, play, run, effectLevel, accuracy } = createShip();
        expect(cardDefinitions.holdSteady).toMatchObject({ targetType: 'no-target', system: 'helm', parameters: { cost: 1, evasion: 0, accuracy: 20, duration: 6 } });

        // The other ship is flying something that makes it harder to hit.
        other.helmState.evasionModifier = 30;
        expect(accuracy(ship, other)).toBe(70);

        const { card, played } = play('holdSteady');
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.evasion).toBe(0);
        expect(effectLevel('helm', 'holdingSteady')).toBe(20);
        expect(accuracy(ship, other)).toBe(90);

        run(5900);
        expect(helm.activeManeuver).not.toBeNull();
        expect(ship.getPosition(state.currentTime)).toMatchObject({ x: 0, y: 0, angle: 0 });
        expect(accuracy(ship, other)).toBe(90);

        run(200);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.deck.filter(candidate => candidate === card)).toHaveLength(1);
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
        expect(accuracy(ship, other)).toBe(70);
    });

    it('stops steadying the weapons as soon as the ship flies something else', () => {
        const { ship, other, play, run, effectLevel, accuracy } = createShip();
        other.helmState.evasionModifier = 30;

        play('holdSteady');
        run(1000);
        expect(play('burn', '6,0').played).toBe(true);

        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
        expect(accuracy(ship, other)).toBe(70);
    });

    it('loses Momentum a level at a time, as the ship is still', () => {
        const { play, run, momentum, runUntilManeuverEnds } = createShip();

        play('burn', '6,0');
        runUntilManeuverEnds();
        play('holdSteady');
        expect(momentum()).toBeGreaterThan(0);

        run(2200);
        expect(momentum()).toBe(2);

        run(2500);
        expect(momentum()).toBe(0);
    });
});

/** The keyframes of the ship's current motion, as positions with the time they're reached after the start, for judging the shape of a path. */
function motionPath(ship: PlayerShip) {
    const start = ship.motion[0].time;
    return ship.motion.map(keyframe => ({ time: keyframe.time - start, x: keyframe.x, y: keyframe.y, angle: keyframe.angle }));
}

/** The last keyframe of a path where the ship is still where it started, at the origin: where it has finished turning on the spot, if it does, and sets off. */
function settingOff<T extends { x: number; y: number }>(path: T[]) {
    let last = path[0];
    for (const keyframe of path) {
        if (Math.hypot(keyframe.x, keyframe.y) < 1e-6) {
            last = keyframe;
        }
    }
    return last;
}

/** How many times a path crosses the straight line from the ship at the origin to a target on the x axis, counting only swings at least the given distance out. */
function crossings(path: { y: number }[], threshold = 0.2) {
    let count = 0;
    let side = 0;
    for (const { y } of path) {
        if (Math.abs(y) > threshold && Math.sign(y) !== side) {
            count += side === 0 ? 0 : 1;
            side = Math.sign(y);
        }
    }
    return count;
}

describe('Zig-Zag', () => {
    /** Plays Zig-Zag from the origin to a target on the x axis, and says what its path was like. */
    function fly(distance: number) {
        const { ship, helm, play } = createShip();
        expect(play('zigZag', `${distance},0`).played).toBe(true);
        const path = motionPath(ship);
        return { path, helm, crossings: crossings(path, 0.5), width: Math.max(...path.map(({ y }) => Math.abs(y))) };
    }

    it('weaves gently to the target, facing it all the way', () => {
        const { path, helm, width } = fly(8);
        expect(cardDefinitions.zigZag).toMatchObject({ targetType: 'location', minDistance: 5, path: { legLength: 2.6, width: 1.8 }, parameters: { cost: 2, evasion: 25 } });
        expect(helm.evasion).toBe(25);

        expect(width).toBeGreaterThan(1.2);
        for (const keyframe of path) {
            expect(keyframe.angle).toBeCloseTo(0);
        }

        // It starts and ends on the line.
        const end = path[path.length - 1];
        expect(end.x).toBeCloseTo(8);
        expect(end.y).toBeCloseTo(0);
    });

    it('has more legs, but no wider a path, the further it goes', () => {
        const near = fly(5);
        const middling = fly(10);
        const far = fly(20);

        expect(near.crossings).toBeGreaterThanOrEqual(1);
        expect(middling.crossings).toBeGreaterThan(near.crossings);
        expect(far.crossings).toBeGreaterThan(middling.crossings);
        expect(far.crossings).toBeGreaterThanOrEqual(middling.crossings * 1.5);

        // The shortest moves taper off before they reach full width, but past that, it's no wider.
        expect(near.width).toBeLessThanOrEqual(middling.width + 0.05);
        expect(far.width).toBeCloseTo(middling.width, 1);
    });

    it('gains legs one at a time as the distance grows', () => {
        let previous = fly(5).crossings;
        for (let distance = 5.5; distance <= 16; distance += 0.5) {
            const { crossings: count } = fly(distance);
            expect(count).toBeGreaterThanOrEqual(previous);
            expect(count - previous).toBeLessThanOrEqual(1);
            previous = count;
        }
    });

    it('cannot be played too close', () => {
        const { play } = createShip();
        expect(play('zigZag', '4.5,0').played).toBe(false);
    });
});

describe('Slow & Steady', () => {
    const definition = cardDefinitions.slowAndSteady;
    /** Its speed, in units a second, before helm power to spare or Momentum speed it up. */
    const speed = 0.68;
    /** It turns 180 degrees in about 5.9 seconds, before anything speeds it up. */
    const turnRate = 0.68 * Math.PI / 4000;

    /** Slow & Steady's path from the origin, with the ship facing along the x axis, to the given target. */
    const pathTo = (x: number, y: number, speedMultiplier?: number) => calculateMotionPath({ x: 0, y: 0, angle: 0 }, definition, { x, y }, { speedMultiplier })!;

    /** How fast the ship goes from one keyframe to the next, in units a second. */
    const speedBetween = (from: { x: number; y: number; time: number }, to: { x: number; y: number; time: number }) => Math.hypot(to.x - from.x, to.y - from.y) / (to.time - from.time) * 1000;

    it('gets under way without turning on the spot, picking up speed and coming round onto the target', () => {
        expect(definition).toMatchObject({
            targetType: 'location',
            system: 'helm',
            traits: ['primary'],
            path: { shape: 'getUnderway', startSpeed: 0.15, accelerationTime: 2 },
            baseSpeed: speed,
            baseRotationSpeed: 0.68,
            parameters: { cost: 1, evasion: 0 },
        });
        expect(definition).not.toHaveProperty('startFacing');
    });

    it('sets off slowly the way the ship faces, whichever way the target is', () => {
        for (const [x, y] of [[6, 0], [4, -4], [0, 6], [0, -6], [-6, 0], [-6, 0.5], [0, 0.5]]) {
            const path = pathTo(x, y);

            // Every keyframe after the start has the ship somewhere else: it never stops to turn.
            for (const keyframe of path.slice(1)) {
                expect(Math.hypot(keyframe.x, keyframe.y)).toBeGreaterThan(1e-6);
            }

            // Half a second in, it's moving off forwards, at no more than a fraction of its full speed.
            const first = path.find(keyframe => keyframe.time >= 500)!;
            expect(first.x).toBeGreaterThan(0.005);
            expect(Math.abs(first.y)).toBeLessThan(first.x / 5);
            expect(speedBetween(path[0], first)).toBeLessThan(speed * 0.4);
        }
    });

    it('speeds up to full speed for a target straight ahead, flying straight there', () => {
        const path = pathTo(6, 0);
        for (const keyframe of path) {
            expect(keyframe.y).toBeCloseTo(0);
            expect(keyframe.angle).toBeCloseTo(0);
        }

        // From slow, up to full speed over 2 seconds, so most of a second longer than going the whole way at full speed.
        // It goes a little faster than that in the middle, to make up for slowing to a stop at the end.
        const fastest = Math.max(...path.slice(1).map((keyframe, index) => speedBetween(path[index], keyframe)));
        expect(fastest).toBeGreaterThan(speed - 0.01);
        expect(fastest).toBeLessThan(speed * 1.15);
        expect(path[path.length - 1].time).toBeGreaterThan(6 / speed * 1000 + 400);
        expect(path[path.length - 1].time).toBeLessThan(6 / speed * 1000 + 1000);
        expect(speedBetween(path[path.length - 2], path[path.length - 1])).toBeLessThan(0.3);
    });

    it('turns towards the side the target is on, no faster than its rotation speed', () => {
        for (const [y, side] of [[-6, 1], [6, -1]]) {
            const path = pathTo(0, y);
            for (let index = 1; index < path.length; index++) {
                const turn = clampAngle(path[index].angle - path[index - 1].angle);
                expect(Math.sign(turn) * side).toBeGreaterThanOrEqual(0);
                // Allowing for going a little faster in the middle, to make up for slowing to a stop at the end.
                expect(Math.abs(turn)).toBeLessThanOrEqual(turnRate * 1.15 * (path[index].time - path[index - 1].time) + 1e-6);
            }

            // It curves round onto the target (tightly), rather than heading there from the start.
            expect(Math.max(...path.map(keyframe => keyframe.x))).toBeGreaterThan(0.15);
        }
    });

    it('comes round tightly for a target behind, rather than swinging wide', () => {
        const path = pathTo(-6, 0);
        expect(Math.max(...path.map(keyframe => keyframe.x))).toBeLessThan(0.5);
        expect(Math.max(...path.map(keyframe => Math.abs(keyframe.y)))).toBeLessThan(1.5);

        // About as long as turning round on the spot then flying straight there would take.
        expect(path[path.length - 1].time).toBeLessThan(6000 / speed + Math.PI / turnRate);
    });

    it('slows down to turn in to a target close to one side, rather than circling it', () => {
        const path = pathTo(0, 0.5);
        const end = path[path.length - 1];
        expect(Math.max(...path.map(keyframe => keyframe.x))).toBeLessThan(0.5);
        expect(Math.min(...path.map(keyframe => keyframe.y))).toBeGreaterThan(-0.01);
        expect(end.time).toBeLessThan(5000);
    });

    it('ends exactly on the target, facing the way it was going, wherever the target is', () => {
        for (let x = -12; x <= 12; x += 1.5) {
            for (let y = -12; y <= 12; y += 1.5) {
                const range = Math.hypot(x, y);
                if (range < 0.1) {
                    continue;
                }

                const path = pathTo(x, y);
                const end = path[path.length - 1];
                expect(end.x).toBe(x);
                expect(end.y).toBe(y);
                // To within about a degree: the last step is short, so its direction is only roughly the way the ship was going.
                expect(Math.abs(clampAngle(end.angle - determineAngle(path[path.length - 2], end)))).toBeLessThan(0.02);

                // It never wanders off, and takes no more than a couple of seconds longer than turning on the spot then flying straight there.
                for (const keyframe of path) {
                    expect(Math.hypot(keyframe.x - x, keyframe.y - y)).toBeLessThan(range + 0.5);
                }
                expect(end.time).toBeLessThan(range / speed * 1000 + Math.PI / turnRate + 2500);
            }
        }
    });

    it('flies the same path sooner when the ship is speeded up', () => {
        const path = pathTo(-3, 4);
        const faster = pathTo(-3, 4, 1.25);
        const duration = path[path.length - 1].time;
        const fasterDuration = faster[faster.length - 1].time;
        expect(fasterDuration).toBeCloseTo(duration / 1.25, -2);

        // The same way along each, at the same fraction of the way through.
        for (let fraction = 0.1; fraction < 1; fraction += 0.1) {
            const at = interpolatePosition(path, duration * fraction);
            const fasterAt = interpolatePosition(faster, fasterDuration * fraction);
            expect(Math.hypot(at.x - fasterAt.x, at.y - fasterAt.y)).toBeLessThan(0.15);
        }
    });

    it('is flown as the path says, the maneuver lasting until the ship reaches the target', () => {
        const { state, ship, helm, play, maneuverDuration, runUntilManeuverEnds } = createShip();
        leaveNoPowerToSpare(helm, 1);
        const expected = pathTo(-4, 3);

        expect(play('slowAndSteady', '-4,3').played).toBe(true);
        expect(maneuverDuration()).toBeCloseTo(expected[expected.length - 1].time);

        // Moving off forwards, a moment later, not having turned on the spot.
        state.tick(1500);
        const early = ship.getPosition(state.currentTime);
        expect(early.x).toBeGreaterThan(0.05);
        expect(Math.abs(early.angle)).toBeLessThan(turnRate * 1.15 * 1500 + 0.01);

        runUntilManeuverEnds();
        const end = ship.getPosition(state.currentTime);
        expect(end.x).toBeCloseTo(-4);
        expect(end.y).toBeCloseTo(3);
        expect(end.angle).toBeCloseTo(expected[expected.length - 1].angle);
    });
});

describe('Sharp Turn', () => {
    /** Plays Sharp Turn from the origin, with the ship facing along the x axis, to the given target. */
    function fly(target: string) {
        const { ship, helm, play, maneuverDuration } = createShip();
        leaveNoPowerToSpare(helm, 2);
        expect(play('sharpTurn', target).played).toBe(true);
        return { path: motionPath(ship), helm, duration: maneuverDuration() };
    }

    it('carries straight on for 5 units without turning first, then turns hard onto the target, facing the way it goes', () => {
        const { path, helm, duration } = fly('6,6');
        // The first keyframe after the one the maneuver starts from (the ship keeps the keyframe it was at, ahead of the new ones).
        const firstMove = path.find(keyframe => keyframe.time > 0)!;
        expect(cardDefinitions.sharpTurn).toMatchObject({ targetType: 'location', system: 'helm', minDistance: 3, path: { shape: 'sharpTurn', lead: 5, radius: 0.75 }, parameters: { cost: 2, evasion: 20 } });
        expect(helm.evasion).toBe(20);

        // Straight on along the x axis to start with, for 5 units, taking well over 3 seconds at 1.5 units a second (it eases into the move).
        expect(firstMove.x).toBeGreaterThan(0);
        // (The curve it's flown along rounds off the corner where it turns a little.)
        for (const keyframe of path.filter(candidate => candidate.x < 4)) {
            expect(keyframe.y).toBeCloseTo(0, 1);
            expect(keyframe.angle).toBeCloseTo(0, 2);
        }
        const reachesTurn = path.find(keyframe => keyframe.x >= 4.9)!;
        expect(Math.abs(reachesTurn.y)).toBeLessThan(0.1);
        expect(reachesTurn.time).toBeGreaterThan(3200);
        expect(reachesTurn.time).toBeLessThan(3900);

        // Then it turns right (down the screen), staying within the radius of the turn of the line it was on, and heads straight for the target.
        const end = path[path.length - 1];
        expect(end.x).toBeCloseTo(6);
        expect(end.y).toBeCloseTo(6);
        expect(end.angle).toBeCloseTo(determineAngle(path[path.length - 2], end));
        expect(end.angle).toBeLessThan(-Math.PI / 4);
        for (const keyframe of path) {
            expect(keyframe.y).toBeGreaterThan(-0.01);
            if (keyframe.y < 0.75) {
                expect(keyframe.x).toBeLessThan(5 + 0.75 + 0.01);
            }
        }
        expect(duration).toBeGreaterThan((5 + 5) / 1.5 * 1000);
    });

    it('turns left for a target to the left, and can turn right round for one behind', () => {
        expect(Math.min(...fly('4,-6').path.map(keyframe => keyframe.y))).toBeLessThan(-5);

        const behind = fly('-3,3').path;
        const end = behind[behind.length - 1];
        expect(end.x).toBeCloseTo(-3);
        expect(end.y).toBeCloseTo(3);
        expect(Math.abs(clampAngle(end.angle))).toBeGreaterThan(Math.PI / 2);
        expect(Math.max(...behind.map(keyframe => keyframe.x))).toBeGreaterThan(5);
    });

    it('cannot be played too close', () => {
        const { play } = createShip();
        expect(play('sharpTurn', '2,0').played).toBe(false);
    });
});

describe('Broadside', () => {
    /** A ship as `createShip` makes, facing the given angle, and a raider hostile to it at the given location if there is one. */
    function createBroadsideShip(angle = 0, raiderAt?: [number, number]) {
        rooms.createState().initFactions([
            { id: 'player' },
            { id: 'raiders', relations: { player: RelationshipType.Hostile } },
        ], 'player');
        const world = createShip();
        const { state, ship } = world;
        leaveNoPowerToSpare(world.helm, 1);
        ship.setMotion(new MotionKeyframe(state.currentTime, 0, 0, angle));

        if (raiderAt) {
            state.add(new AiShip(state, { ...shipSetup('raiders', raiderAt[0], raiderAt[1]), goal: { type: 'search-and-destroy' }, skill: 1 }));
        }

        const startTime = state.currentTime;
        const angleAt = (fraction: number) => clampAngle(ship.getPosition(startTime + world.maneuverDuration() * fraction).angle);

        /** Flies the player's ship alone, so that no raider's AI moves it, until its maneuver is over. */
        const fly = () => {
            while (world.helm.activeManeuver) {
                state.currentTime += 100;
                ship.tick(100, state.currentTime);
            }
        };

        return { ...world, angleAt, fly };
    }

    it('moves briskly to the target, in a straight line', () => {
        const { ship, helm, play, maneuverDuration } = createBroadsideShip(0, [3, -8]);
        expect(cardDefinitions.broadside).toMatchObject({ targetType: 'location', system: 'helm', baseSpeed: 0.9, baseRotationSpeed: 0.9, parameters: { cost: 1, evasion: 0 } });

        const { card, played } = play('broadside', '6,0');
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(maneuverDuration()).toBeCloseTo(6 / 0.9 * 1000);
        expect(helm.evasion).toBe(0);

        for (const keyframe of motionPath(ship)) {
            expect(keyframe.y).toBeCloseTo(0);
        }
    });

    it('turns side-on towards the hostile ship on its left, half way along, and straightens up again by the end', () => {
        const { state, ship, play, angleAt, fly } = createBroadsideShip(0, [3, -8]);

        expect(play('broadside', '6,0').played).toBe(true);
        expect(angleAt(0)).toBeCloseTo(0);
        expect(angleAt(0.25)).toBeGreaterThan(0.3);
        expect(angleAt(0.25)).toBeLessThan(Math.PI / 2 - 0.3);
        // Side-on to within a few degrees: the half way point falls between keyframes.
        expect(angleAt(0.5)).toBeCloseTo(Math.PI / 2, 1);
        expect(angleAt(0.75)).toBeGreaterThan(0.3);
        expect(angleAt(0.75)).toBeLessThan(Math.PI / 2 - 0.3);

        fly();
        const end = ship.getPosition(state.currentTime);
        expect(end.x).toBeCloseTo(6);
        expect(end.y).toBeCloseTo(0);
        expect(end.angle).toBeCloseTo(0);
    });

    it('turns the other way for a hostile ship on its right', () => {
        const { play, angleAt } = createBroadsideShip(0, [3, 8]);

        expect(play('broadside', '6,0').played).toBe(true);
        expect(angleAt(0.5)).toBeCloseTo(-Math.PI / 2, 1);
    });

    it('goes by which side of its direction of travel the hostile ship is on, not which side of the map', () => {
        // Travelling back along the x axis, a raider that was to the left (up the screen) is now to the right, so it faces up the screen too.
        const { play, angleAt } = createBroadsideShip(Math.PI, [-3, -8]);

        expect(play('broadside', '-6,0').played).toBe(true);
        expect(angleAt(0.5)).toBeCloseTo(Math.PI / 2, 1);
    });

    it('turns to face the way it is going before it moves, finishing the last of the turn on the move, and never moves backwards', () => {
        const { ship, play, maneuverDuration } = createBroadsideShip(0, [-3, -8]);
        expect(cardDefinitions.broadside).toMatchObject({ turnWhileMoving: 35 * Math.PI / 180 });

        expect(play('broadside', '-6,0').played).toBe(true);
        const path = motionPath(ship);
        const turned = settingOff(path);

        // It turns on the spot to within 35 degrees of facing back along the x axis, which takes 145/180 of 4 seconds, at 0.9 times that speed.
        expect(Math.abs(clampAngle(turned.angle))).toBeCloseTo(Math.PI - 35 * Math.PI / 180);
        expect(turned.time).toBeCloseTo(4000 * 145 / 180 / 0.9);
        expect(maneuverDuration()).toBeCloseTo((4000 * 145 / 180 + 6000) / 0.9);

        // Then it moves, facing within 35 degrees of the way it's going, until it turns side-on.
        for (const keyframe of path) {
            expect(keyframe.x).toBeLessThanOrEqual(1e-6);
        }
    });

    it('with no hostile ship, turns whichever way is less far from its heading', () => {
        const left = createBroadsideShip(0.3);
        expect(left.play('broadside', '6,0').played).toBe(true);
        expect(left.angleAt(0.5)).toBeCloseTo(Math.PI / 2, 1);

        const right = createBroadsideShip(-0.3);
        expect(right.play('broadside', '6,0').played).toBe(true);
        expect(right.angleAt(0.5)).toBeCloseTo(-Math.PI / 2, 1);

        // Dead ahead, it's the left.
        const ahead = createBroadsideShip(0);
        expect(ahead.play('broadside', '6,0').played).toBe(true);
        expect(ahead.angleAt(0.5)).toBeCloseTo(Math.PI / 2, 1);
    });
});

describe('Slingshot', () => {
    /** A ship facing along the x axis from the origin, with a raider hostile to it at the given location, and a way to fly the ship alone, noting how close it gets to the raider. */
    function createSlingshotShip(raiderAt: [number, number] = [6, 0]) {
        const world = createRelativeWorld();
        const raider = world.addRaider(...raiderAt);
        let closest = Infinity;
        const fly = () => {
            while (world.helm.activeManeuver) {
                world.runShip(100);
                closest = Math.min(closest, world.rangeTo(raider));
            }
            return closest;
        };
        return { ...world, raider, fly };
    }

    it('is an uncommon location card that gains 2 Momentum, with no AI', () => {
        expect(cardDefinitions.slingshot).toMatchObject({
            targetType: 'location', system: 'helm', rarity: 'uncommon', path: { shape: 'slingshot', radius: 2 },
            parameters: { cost: 3, evasion: 30, momentum: 2 },
        });
        // However close the point it flies out to.
        expect(cardDefinitions.slingshot).not.toHaveProperty('minDistance');
        expect(getCardDefinition('slingshot').synergy).toEqual({ provides: ['momentum'] });
        expect(getCardEvaluator('slingshot')).toBeUndefined();

        const { helm, play, momentum } = createSlingshotShip();
        const { card, played } = play('slingshot', '0,-6');
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(momentum()).toBe(2);
        // Its own 30, and 3 for each level of Momentum.
        expect(helm.evasion).toBe(30 + 2 * 3);
    });

    it('flies at the closest hostile ship, swings round its far side, and out to the point, facing the way it goes', () => {
        const { play, fly, position, ship } = createSlingshotShip([6, 0]);

        // The point is back past the start, to the left (up the screen), so it turns left round the raider, passing it on its right.
        expect(play('slingshot', '0,-6').played).toBe(true);
        const path = motionPath(ship);
        expect(Math.max(...path.map(keyframe => keyframe.x))).toBeGreaterThan(7.5);
        expect(Math.max(...path.map(keyframe => keyframe.y))).toBeGreaterThan(1.5);

        const closest = fly();
        expect(closest).toBeGreaterThan(1.9);
        expect(closest).toBeLessThan(2.1);
        const end = position();
        expect(end.x).toBeCloseTo(0, 3);
        expect(end.y).toBeCloseTo(-6, 3);
        expect(end.angle).toBeCloseTo(determineAngle(path[path.length - 2], path[path.length - 1]), 1);
    });

    it('turns the other way for a point on the other side', () => {
        const { play, ship } = createSlingshotShip([6, 0]);

        expect(play('slingshot', '0,6').played).toBe(true);
        expect(Math.min(...motionPath(ship).map(keyframe => keyframe.y))).toBeLessThan(-1.5);
    });

    it('goes for whichever hostile ship is closest to the ship, not to the point', () => {
        const { play, ship, addRaider } = createSlingshotShip([6, 0]);
        addRaider(-10, 10);

        expect(play('slingshot', '-8,8').played).toBe(true);
        expect(Math.max(...motionPath(ship).map(keyframe => keyframe.x))).toBeGreaterThan(7.5);
    });

    it('turns to face the way it sets off before moving, finishing the turn on the move', () => {
        const { play, ship } = createSlingshotShip([-6, 0]);

        expect(play('slingshot', '0,6').played).toBe(true);
        const path = motionPath(ship);
        const turned = settingOff(path);
        expect(turned.time).toBeGreaterThan(0);
        expect(Math.abs(clampAngle(turned.angle))).toBeGreaterThan(Math.PI / 2);
        for (const keyframe of path) {
            expect(keyframe.x).toBeLessThanOrEqual(1e-6);
        }
    });

    it('cannot be played with no hostile ship about, or right by one', () => {
        const { helm, play, momentum } = createRelativeWorld();
        expect(play('slingshot', '0,-6').played).toBe(false);

        const near = createSlingshotShip([0.5, 0]);
        expect(near.play('slingshot', '0,-6').played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
        expect(momentum()).toBe(0);
    });
});

describe('Sweep', () => {
    it('is as hard to hit as its options say, whichever way it is flown', () => {
        expect(cardDefinitions.sweep).toMatchObject({ targetType: 'choice', parameters: { cost: 2, evasion: 20 } });

        for (const option of ['sweepLeft', 'sweepRight'] as const) {
            const { helm, play } = createShip();
            expect(cardDefinitions[option]).toMatchObject({ parameters: { evasion: 20 } });

            const { card, played } = play('sweep', '6,0', option);
            expect(played).toBe(true);
            expect(helm.activeManeuver!.card).toBe(card);
            expect(helm.evasion).toBe(20);
        }
    });

    /** Plays the given option from the origin, facing along the x axis, to a target 6 units away, and says how the heading changes along the way. */
    function fly(option: 'sweepLeft' | 'sweepRight') {
        // From where it has turned on the spot to the heading it sets off at.
        const whole = calculateMotionPath({ x: 0, y: 0, angle: 0 }, cardDefinitions[option], { x: 6, y: 0 })!;
        const path = whole.slice(whole.indexOf(settingOff(whole)));
        const lengths = path.map((keyframe, index) => index === 0 ? 0 : Math.hypot(keyframe.x - path[index - 1].x, keyframe.y - path[index - 1].y));
        const travelled = lengths.map((_, index) => lengths.slice(0, index + 1).reduce((sum, length) => sum + length, 0));
        const total = travelled[travelled.length - 1];
        const first = path[0].angle;
        const last = path[path.length - 1].angle;

        return { path, travelled, total, first, last };
    }

    it('curves out to one side, and turns the way its name says', () => {
        const left = fly('sweepLeft');
        const right = fly('sweepRight');

        // A left sweep turns anticlockwise (an increasing angle), bulging out to the right of the line (positive y).
        expect(left.last).toBeGreaterThan(left.first + 1);
        expect(Math.max(...left.path.map(keyframe => keyframe.y))).toBeGreaterThan(1);
        expect(Math.min(...left.path.map(keyframe => keyframe.y))).toBeGreaterThan(-0.05);

        expect(right.last).toBeLessThan(right.first - 1);
        expect(Math.min(...right.path.map(keyframe => keyframe.y))).toBeLessThan(-1);
        expect(Math.max(...right.path.map(keyframe => keyframe.y))).toBeLessThan(0.05);
    });

    it('turns evenly, in a symmetrical curve, as far off the line at the end as at the start', () => {
        for (const option of ['sweepLeft', 'sweepRight'] as const) {
            const { path, travelled, total, first, last } = fly(option);

            // It sets off 50 degrees to one side of the line to the target, and arrives 50 degrees to the other.
            expect(Math.abs(first)).toBeCloseTo(50 * Math.PI / 180, 2);
            expect(last).toBeCloseTo(-first, 2);

            // Half way along, it's facing along the line, at the furthest point from it.
            const half = travelled.findIndex(distance => distance >= total * 0.5);
            expect(path[half].angle).toBeCloseTo(0, 1);
            const furthest = Math.max(...path.map(keyframe => Math.abs(keyframe.y)));
            expect(Math.abs(path[half].y)).toBeGreaterThan(furthest - 0.05);
            expect(path[half].x).toBeCloseTo(3, 0);

            // It arrives on the target.
            expect(path[path.length - 1].x).toBeCloseTo(6);
            expect(path[path.length - 1].y).toBeCloseTo(0);
        }
    });

    /** The whole of a sweep to a target 6 units away along the x axis, from the origin, facing along it, with a hostile ship at the given place, if there is one. */
    const sweepPath = (option: 'sweepLeft' | 'sweepRight', hostilePosition?: { x: number; y: number }) =>
        calculateMotionPath({ x: 0, y: 0, angle: 0 }, cardDefinitions[option], { x: 6, y: 0 }, { hostilePosition })!;

    it('finishes facing the closest hostile ship, whichever way it curves', () => {
        for (const option of ['sweepLeft', 'sweepRight'] as const) {
            for (const hostile of [{ x: 6, y: -9 }, { x: 6, y: 9 }, { x: 15, y: 0 }, { x: -3, y: 4 }]) {
                const path = sweepPath(option, hostile);
                const end = path[path.length - 1];

                expect(end.x).toBeCloseTo(6);
                expect(end.y).toBeCloseTo(0);
                expect(Math.abs(clampAngle(end.angle - determineAngle(end, hostile)))).toBeLessThan(1e-6);
            }
        }
    });

    it('swings round onto the hostile ship only over the end of the route, which is the same route as without one', () => {
        for (const option of ['sweepLeft', 'sweepRight'] as const) {
            const without = sweepPath(option);
            const path = sweepPath(option, { x: 6, y: -9 });
            expect(path.length).toBe(without.length);

            path.forEach((keyframe, index) => {
                expect(keyframe.time).toBeCloseTo(without[index].time, 6);
                expect(keyframe.x).toBeCloseTo(without[index].x, 6);
                expect(keyframe.y).toBeCloseTo(without[index].y, 6);
            });

            // The first two thirds of it is flown exactly as it would be without one.
            const settled = path.findIndex(keyframe => keyframe.time >= path[path.length - 1].time * 0.6);
            for (let index = 0; index < settled; index++) {
                expect(path[index].angle).toBeCloseTo(without[index].angle, 6);
            }

            // Whereas the end of it is turned.
            expect(Math.abs(clampAngle(path[path.length - 1].angle - without[without.length - 1].angle))).toBeGreaterThan(0.5);
        }
    });

    it('is as it was with no hostile ship about', () => {
        for (const option of ['sweepLeft', 'sweepRight'] as const) {
            const none = calculateMotionPath({ x: 0, y: 0, angle: 0 }, cardDefinitions[option], { x: 6, y: 0 }, { hostilePosition: null })!;
            expect(none).toEqual(calculateMotionPath({ x: 0, y: 0, angle: 0 }, cardDefinitions[option], { x: 6, y: 0 })!);

            // It arrives facing along the line to the target, turned 50 degrees the other way to how it set off, as before.
            const { first, last } = fly(option);
            expect(last).toBeCloseTo(-first, 2);
        }
    });

    it('stays symmetrical, whichever hostile ship it turns onto', () => {
        const left = sweepPath('sweepLeft', { x: 6, y: -9 });
        const right = sweepPath('sweepRight', { x: 6, y: 9 });

        // A right sweep onto a hostile ship mirrored in the line to the target is the left sweep, mirrored.
        left.forEach((keyframe, index) => {
            expect(right[index].time).toBeCloseTo(keyframe.time, 6);
            expect(right[index].x).toBeCloseTo(keyframe.x, 6);
            expect(right[index].y).toBeCloseTo(-keyframe.y, 6);
            expect(clampAngle(right[index].angle + keyframe.angle)).toBeCloseTo(0, 6);
        });
    });

    it('stays smooth: no lurches in speed, or sudden spins, from one keyframe to the next', () => {
        for (const option of ['sweepLeft', 'sweepRight'] as const) {
            const whole = sweepPath(option, { x: 6, y: -9 });
            const path = whole.slice(whole.indexOf(settingOff(whole)));
            const steps = path.slice(1).map((keyframe, index) => ({
                time: keyframe.time - path[index].time,
                length: Math.hypot(keyframe.x - path[index].x, keyframe.y - path[index].y),
                turn: Math.abs(clampAngle(keyframe.angle - path[index].angle)),
            }));

            // Close together in time, with no sudden spins.
            for (const step of steps) {
                expect(step.time).toBeLessThanOrEqual(150 + 1e-6);
                expect(step.turn).toBeLessThan(0.25);
            }

            // It eases in and out over the first and last 600ms, and holds a steady speed between.
            const speeds = steps.map(step => step.length / step.time);
            const cruising = speeds.slice(5, speeds.length - 5);
            expect(cruising.length).toBeGreaterThan(5);
            for (const speed of cruising) {
                expect(Math.abs(speed - cruising[0])).toBeLessThan(cruising[0] * 0.1);
            }
        }
    });

    it('is flown to finish facing the closest hostile ship when played', () => {
        const { ship, state, play, addRaider, runShip } = createRelativeWorld();
        addRaider(6, -9);
        addRaider(40, 40);

        expect(play('sweep', '6,0', 'sweepLeft').played).toBe(true);
        runShip(8000);

        const end = ship.getPosition(state.currentTime);
        expect(end.x).toBeCloseTo(6, 1);
        expect(end.y).toBeCloseTo(0, 1);
        expect(Math.abs(clampAngle(end.angle - determineAngle(end, { x: 6, y: -9 })))).toBeLessThan(0.05);
    });
});

describe('Lock On', () => {
    /**
     * A ship as `createShip` makes, where the player's ships are hostile to raiders, with a way to add raider ships that stay wherever they're put.
     * Only the player's ship is ticked, so that no raider's AI moves it.
     */
    function createLockingShip() {
        rooms.createState().initFactions([
            { id: 'player' },
            { id: 'raiders', relations: { player: RelationshipType.Hostile } },
        ], 'player');
        const world = createShip();
        const { state, ship, helm } = world;
        leaveNoPowerToSpare(helm, 2);

        const addRaider = (x: number, y: number) => {
            const raider = new AiShip(state, { ...shipSetup('raiders', x, y), goal: { type: 'search-and-destroy' }, skill: 1 });
            state.add(raider);
            return raider;
        };
        const moveTo = (raider: AiShip, x: number, y: number) => raider.setMotion(new MotionKeyframe(state.currentTime, x, y, 0));
        const runShip = (duration: number) => {
            for (let t = 0; t < duration; t += 100) {
                state.currentTime += 100;
                ship.tick(100, state.currentTime);
            }
        };
        const angle = () => ship.getPosition(state.currentTime).angle;
        const playOn = (target: PlayerShip | AiShip) => {
            ship.updateKnownObjects(state.currentTime);
            const card = new CardState(ship.getCardId(), 'lockOn');
            helm.addCardToHand(card);
            return { card, played: helm.playCard(card.id, 'lockOn', 'ship', target.id) !== null };
        };

        return { ...world, addRaider, moveTo, runShip, angle, playOn };
    }

    it('is a common, hostile-ship-targeted card that says it stops the ship', () => {
        expect(cardDefinitions.lockOn).toMatchObject({ targetType: 'ship', targetRelationship: 'hostile', system: 'helm', parameters: { cost: 2, evasion: 0, accuracy: 20, duration: 8 } });
        expect(cardDefinitions.lockOn).not.toHaveProperty('rarity');
        expect(cardDefinitions).not.toHaveProperty('holdSteady');
        expect(getCardEvaluator('lockOn')).toBeUndefined();
        expect(getShopCardTypes('helm')).toContain('lockOn');
    });

    it('turns on the spot to face the chosen ship, 45 degrees a second, for 8 seconds', () => {
        const { state, ship, helm, playOn, addRaider, runShip, angle } = createLockingShip();

        // It faces the chosen raider, not the closer one.
        const chosen = addRaider(0, -10);
        addRaider(-3, 0);

        const { card, played } = playOn(chosen);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(8000);
        expect(helm.evasion).toBe(0);

        runShip(1000);
        expect(angle()).toBeGreaterThan(Math.PI / 4 - 0.15);
        expect(angle()).toBeLessThan(Math.PI / 4 + 0.05);

        runShip(1500);
        expect(angle()).toBeCloseTo(Math.PI / 2, 2);
        expect(ship.getPosition(state.currentTime)).toMatchObject({ x: 0, y: 0 });

        runShip(5400);
        expect(helm.activeManeuver).not.toBeNull();
        expect(angle()).toBeCloseTo(Math.PI / 2, 2);

        runShip(200);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.deck.filter(candidate => candidate === card)).toHaveLength(1);

        // It holds its heading once it's done.
        runShip(1000);
        expect(angle()).toBeCloseTo(Math.PI / 2, 2);
        expect(ship.getPosition(state.currentTime)).toMatchObject({ x: 0, y: 0 });
    });

    it('brings the ship to a stop where it is', () => {
        const { state, ship, play, playOn, addRaider, runShip } = createLockingShip();
        const raider = addRaider(0, 10);

        play('burn', '6,0');
        runShip(1000);
        const flyingAt = ship.getPosition(state.currentTime);
        expect(flyingAt.x).toBeGreaterThan(0.5);
        expect(flyingAt.x).toBeLessThan(5);

        expect(playOn(raider).played).toBe(true);
        runShip(300);
        const stoppedAt = ship.getPosition(state.currentTime);
        expect(stoppedAt.x).toBeLessThan(flyingAt.x + 0.5);

        runShip(5000);
        expect(ship.getPosition(state.currentTime)).toMatchObject({ x: stoppedAt.x, y: stoppedAt.y });
    });

    it('follows the chosen ship as it moves, ignoring others that come closer', () => {
        const { playOn, addRaider, moveTo, runShip, angle } = createLockingShip();
        const chosen = addRaider(10, 0);
        const other = addRaider(-20, 0);

        playOn(chosen);
        runShip(1000);
        expect(angle()).toBeCloseTo(0, 2);

        // The chosen raider slips round to the side.
        moveTo(chosen, 0, -10);
        runShip(2500);
        expect(angle()).toBeCloseTo(Math.PI / 2, 2);

        // The other raider coming in close behind makes no difference.
        moveTo(other, -3, 0);
        runShip(2000);
        expect(angle()).toBeCloseTo(Math.PI / 2, 2);
    });

    it('makes the ship\'s weapons 20% more accurate until it ends', () => {
        const { ship, other, helm, playOn, addRaider, runShip, effectLevel, accuracy } = createLockingShip();
        const raider = addRaider(0, -10);

        // The other ship is flying something that makes it harder to hit.
        other.helmState.evasionModifier = 30;
        expect(accuracy(ship, other)).toBe(70);

        playOn(raider);
        expect(effectLevel('helm', 'holdingSteady')).toBe(20);
        expect(accuracy(ship, other)).toBe(90);

        runShip(7800);
        expect(helm.activeManeuver).not.toBeNull();
        expect(accuracy(ship, other)).toBe(90);

        runShip(300);
        expect(helm.activeManeuver).toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
        expect(accuracy(ship, other)).toBe(70);
    });

    it('stops turning, and steadying the weapons, as soon as it is called off', () => {
        const { helm, playOn, addRaider, runShip, angle, effectLevel } = createLockingShip();
        const raider = addRaider(0, -10);

        playOn(raider);
        runShip(500);
        helm.cancelActiveManeuver();
        runShip(100);
        expect(helm.activeManeuver).toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);

        runShip(1000);
        const stoppedAt = angle();
        expect(stoppedAt).toBeGreaterThan(0.1);
        expect(stoppedAt).toBeLessThan(Math.PI / 4);

        runShip(2000);
        expect(angle()).toBe(stoppedAt);
    });

    it('stops steadying the weapons as soon as the ship flies something else', () => {
        const { play, playOn, addRaider, runShip, effectLevel } = createLockingShip();

        playOn(addRaider(0, -10));
        runShip(1000);
        expect(play('burn', '6,0').played).toBe(true);
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
    });

    it('is called off when the target is lost', () => {
        const { state, helm, playOn, addRaider, runShip, effectLevel } = createLockingShip();
        const raider = addRaider(0, -10);

        playOn(raider);
        runShip(1000);
        state.remove(raider);
        runShip(200);
        expect(helm.activeManeuver).toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
    });

    it('cannot be played on a friendly ship, or on a location', () => {
        const { ship, other, helm, play, playOn } = createLockingShip();

        expect(playOn(other).played).toBe(false);
        expect(playOn(ship).played).toBe(false);
        expect(play('lockOn', '0,5').played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
    });

    it('loses Momentum, as the ship is still for longer than 2 seconds', () => {
        const { play, playOn, addRaider, run, momentum, runUntilManeuverEnds } = createLockingShip();
        // Straight ahead of the ship, so that it has no turning to do.
        const raider = addRaider(20, 0);

        // Lock On isn't a Momentum card, so following on with it gains nothing.
        play('burn', '6,0');
        runUntilManeuverEnds();
        playOn(raider);
        expect(momentum()).toBe(2);

        run(3100);
        expect(momentum()).toBe(1);

        run(3000);
        expect(momentum()).toBe(0);
    });
});

/**
 * A ship as `createShip` makes, where the player's ships are hostile to raiders, with ways to add raider ships and to fly ships at a steady speed.
 * Only the player's ship is ticked, so other ships only move as they're told to.
 */
function createRelativeWorld() {
    rooms.createState().initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');
    const world = createShip();
    const { state, ship, helm } = world;

    const addRaider = (x: number, y: number, angle = 0) => {
        const raider = new AiShip(state, { ...shipSetup('raiders', x, y), goal: { type: 'search-and-destroy' }, skill: 1 });
        raider.setMotion(new MotionKeyframe(state.currentTime, x, y, angle));
        state.add(raider);
        return raider;
    };
    /** Has a ship fly from where it is in the given direction, at the given speed in units per second, for the next 20 seconds. */
    const fly = (flown: PlayerShip | AiShip, dx: number, dy: number, speed: number) => {
        const from = flown.getPosition(state.currentTime);
        const length = Math.hypot(dx, dy);
        flown.setMotion(...Array.from({ length: 201 }, (_, step) => new MotionKeyframe(
            state.currentTime + step * 100,
            from.x + dx / length * speed * step / 10,
            from.y + dy / length * speed * step / 10,
            from.angle
        )));
    };
    const place = (placed: PlayerShip | AiShip, x: number, y: number, angle = 0) => placed.setMotion(new MotionKeyframe(state.currentTime, x, y, angle));
    const runShip = (duration: number) => {
        for (let t = 0; t < duration; t += 100) {
            state.currentTime += 100;
            ship.tick(100, state.currentTime);
        }
    };
    const playOn = (type: CardType, target: PlayerShip | AiShip) => {
        ship.updateKnownObjects(state.currentTime);
        const card = new CardState(ship.getCardId(), type);
        helm.addCardToHand(card);
        return { card, played: helm.playCard(card.id, type, 'ship', target.id) !== null };
    };
    const position = () => ship.getPosition(state.currentTime);
    /** Where the ship is, relative to the given ship. */
    const offsetFrom = (target: PlayerShip | AiShip) => {
        const own = position();
        const at = target.getPosition(state.currentTime);
        return { x: own.x - at.x, y: own.y - at.y };
    };
    const rangeTo = (target: PlayerShip | AiShip) => Math.hypot(offsetFrom(target).x, offsetFrom(target).y);

    return { ...world, addRaider, fly, place, runShip, playOn, position, offsetFrom, rangeTo };
}

describe('Stand Off', () => {
    it('is a helm card for hostile ships that faces the target, and backs away to stay 8 units from it as it closes in', () => {
        const { helm, addRaider, fly, runShip, playOn, position, rangeTo } = createRelativeWorld();
        expect(cardDefinitions.standOff).toMatchObject({ targetType: 'ship', targetRelationship: 'hostile', system: 'helm', parameters: { cost: 2, evasion: 5, duration: 9, range: 8 } });
        expect(cardDefinitions.standOff).not.toHaveProperty('rarity');
        expect(getCardDefinition('standOff').synergy).toEqual({ provides: ['steadyPlatform'] });

        // A raider 6 units off, closing at 1 unit a second.
        const raider = addRaider(6, 0);
        fly(raider, -1, 0, 1);

        const { card, played } = playOn('standOff', raider);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(9000);
        expect(helm.evasion).toBe(5);

        // It backs off to 8 units, then keeps there, facing the raider all the while.
        runShip(3000);
        expect(rangeTo(raider)).toBeCloseTo(8, 0);
        runShip(4000);
        expect(rangeTo(raider)).toBeCloseTo(8, 0);
        expect(position().x).toBeLessThan(-3);
        expect(position().angle).toBeCloseTo(0, 1);

        runShip(2100);
        expect(helm.activeManeuver).toBeNull();
    });

    it('keeps the range it starts at, if that is further, and never closes in', () => {
        const { addRaider, fly, runShip, playOn, position, rangeTo } = createRelativeWorld();
        const raider = addRaider(12, 0);

        // Moving away, the raider is let go.
        fly(raider, 1, 0, 1);
        expect(playOn('standOff', raider).played).toBe(true);
        runShip(3000);
        expect(position().x).toBeCloseTo(0, 3);
        expect(rangeTo(raider)).toBeGreaterThan(14);
    });

    it('keeps 12 units from a raider that started 12 units away and comes closer', () => {
        const { addRaider, fly, runShip, playOn, rangeTo } = createRelativeWorld();
        const raider = addRaider(12, 0);
        fly(raider, -1, 0, 1);

        expect(playOn('standOff', raider).played).toBe(true);
        runShip(5000);
        expect(rangeTo(raider)).toBeCloseTo(12, 0);
    });

    it('cannot be played on a friendly ship', () => {
        const { helm, other, playOn } = createRelativeWorld();
        expect(playOn('standOff', other).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
    });
});

describe('Orbit', () => {
    it('closes to 7 units from the target, and circles it at a steady 1.5 units a second for 20 seconds, side-on to it', () => {
        const { helm, addRaider, runShip, playOn, position, offsetFrom, rangeTo } = createRelativeWorld();
        expect(cardDefinitions.orbit).toMatchObject({ targetType: 'ship', system: 'helm', parameters: { cost: 2, evasion: 15, duration: 20, radius: 7, speed: 1.5, momentum: 1, momentumInterval: 4 } });
        expect(getCardDefinition('orbit').synergy).toEqual({ provides: ['momentum'] });
        expect(cardDefinitions.orbit).not.toHaveProperty('rarity');
        expect(cardDefinitions.orbit).not.toHaveProperty('targetRelationship');

        const raider = addRaider(10, 0);
        const { card, played } = playOn('orbit', raider);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(20000);
        expect(helm.evasion).toBe(15);

        // It spirals in, then stays 7 units from the raider the rest of the way round, at a steady pace: about 1.5 units a second on average,
        // and never much over 2 (going in and round at once while it spirals). How far round it has gone, and how far it has flown, are added up as it goes.
        let previousBearing = Math.atan2(offsetFrom(raider).y, offsetFrom(raider).x);
        let previousPosition = position();
        let gone = 0;
        let flown = 0;
        for (let elapsed = 0; elapsed < 19900; elapsed += 100) {
            runShip(100);
            const bearing = Math.atan2(offsetFrom(raider).y, offsetFrom(raider).x);
            gone += clampAngle(bearing - previousBearing);
            previousBearing = bearing;
            const step = Math.hypot(position().x - previousPosition.x, position().y - previousPosition.y);
            expect(step).toBeLessThan(0.25);
            flown += step;
            previousPosition = position();
            if (elapsed >= 3000) {
                expect(rangeTo(raider)).toBeGreaterThan(6.5);
                expect(rangeTo(raider)).toBeLessThan(7.5);
            }
        }
        expect(helm.activeManeuver).not.toBeNull();

        expect(flown / 20).toBeLessThan(1.7);

        // About two thirds of the way round.
        expect(Math.abs(gone)).toBeGreaterThan(3.6);
        expect(Math.abs(gone)).toBeLessThan(4.6);

        // Its side is to the raider: its heading is square to the line between them. A ship's angle goes the opposite way round to Math.atan2's.
        const toRaider = Math.atan2(-offsetFrom(raider).y, -offsetFrom(raider).x);
        expect(Math.abs(Math.cos(position().angle + toRaider))).toBeLessThan(0.2);

        runShip(200);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.deck.filter(candidate => candidate === card)).toHaveLength(1);
        const stoppedAt = position();
        runShip(1000);
        expect(position().x).toBeCloseTo(stoppedAt.x, 2);
        expect(position().y).toBeCloseTo(stoppedAt.y, 2);
    });

    it('can be played on friendly ships too', () => {
        const { helm, other, place, playOn } = createRelativeWorld();
        place(other, 0, 10);

        expect(playOn('orbit', other).played).toBe(true);
        expect(helm.activeManeuver).not.toBeNull();
    });

    it('goes round whichever way needs the smaller turn from the ship\'s heading', () => {
        for (const [angle, expected] of [[-Math.PI / 2, 1], [Math.PI / 2, -1]] as const) {
            const { addRaider, place, ship, runShip, playOn, position } = createRelativeWorld();
            const raider = addRaider(10, 0);
            place(ship, 0, 0, angle);

            expect(playOn('orbit', raider).played).toBe(true);
            runShip(1500);
            expect(Math.sign(position().y)).toBe(expected);
        }
    });

    it('follows the target as it moves', () => {
        const { addRaider, fly, runShip, playOn, rangeTo } = createRelativeWorld();
        const raider = addRaider(10, 0);
        fly(raider, 0, 1, 1);

        playOn('orbit', raider);
        for (let elapsed = 0; elapsed < 8000; elapsed += 100) {
            runShip(100);
            if (elapsed >= 3000) {
                expect(rangeTo(raider)).toBeGreaterThan(6.4);
                expect(rangeTo(raider)).toBeLessThan(7.6);
            }
        }
    });

    it('backs out to its circle from a ship it is almost touching, and cannot be played on itself', () => {
        const { ship, helm, addRaider, playOn, runShip, rangeTo } = createRelativeWorld();

        expect(playOn('orbit', ship).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();

        const raider = addRaider(1, 0);
        expect(playOn('orbit', raider).played).toBe(true);
        runShip(5000);
        expect(rangeTo(raider)).toBeGreaterThan(6.5);
    });

    it('stops as soon as it is called off, or the target is lost', () => {
        const { state, helm, addRaider, runShip, playOn, position } = createRelativeWorld();
        const raider = addRaider(10, 0);

        playOn('orbit', raider);
        runShip(1000);
        helm.cancelActiveManeuver();
        runShip(100);
        expect(helm.activeManeuver).toBeNull();
        runShip(1000);
        const stoppedAt = position();
        runShip(2000);
        expect(position().x).toBeCloseTo(stoppedAt.x, 5);
        expect(position().y).toBeCloseTo(stoppedAt.y, 5);

        playOn('orbit', raider);
        runShip(1000);
        state.remove(raider);
        runShip(200);
        expect(helm.activeManeuver).toBeNull();
    });

    it('gains 1 Momentum for every 4 seconds spent circling', () => {
        const { addRaider, runShip, playOn, momentum } = createRelativeWorld();
        const raider = addRaider(10, 0);

        playOn('orbit', raider);
        expect(momentum()).toBe(0);

        runShip(3800);
        expect(momentum()).toBe(0);

        runShip(300);
        expect(momentum()).toBe(1);

        runShip(4000);
        expect(momentum()).toBe(2);

        runShip(4000);
        expect(momentum()).toBe(3);
    });

    it('gains no Momentum once it is called off', () => {
        const { helm, addRaider, runShip, playOn, momentum } = createRelativeWorld();
        const raider = addRaider(10, 0);

        playOn('orbit', raider);
        runShip(1000);
        helm.cancelActiveManeuver();
        runShip(6000);
        expect(momentum()).toBe(0);
    });
});

describe('Circle Strafe', () => {
    it('closes to 6 units from the target, and circles it at a steady 1.4 units a second for 14 seconds, facing it all the way round', () => {
        const { helm, addRaider, runShip, playOn, position, offsetFrom, rangeTo, momentum } = createRelativeWorld();
        expect(cardDefinitions.circleStrafe).toMatchObject({ targetType: 'ship', targetRelationship: 'hostile', rarity: 'rare', system: 'helm', parameters: { cost: 5, evasion: 15, duration: 14, radius: 6, speed: 1.4 } });
        expect(getCardDefinition('circleStrafe').synergy).toBeUndefined();

        const raider = addRaider(10, 0);
        const { card, played } = playOn('circleStrafe', raider);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(14000);
        expect(helm.evasion).toBe(15);

        // The ship starts out facing the raider, and keeps doing so all the way round.
        let previousBearing = Math.atan2(offsetFrom(raider).y, offsetFrom(raider).x);
        let gone = 0;
        for (let elapsed = 0; elapsed < 13900; elapsed += 100) {
            runShip(100);
            const bearing = Math.atan2(offsetFrom(raider).y, offsetFrom(raider).x);
            gone += clampAngle(bearing - previousBearing);
            previousBearing = bearing;

            // A ship's angle goes the opposite way round to Math.atan2's.
            const toRaider = Math.atan2(-offsetFrom(raider).y, -offsetFrom(raider).x);
            expect(Math.cos(position().angle + toRaider)).toBeGreaterThan(0.9);
            if (elapsed >= 3500) {
                expect(rangeTo(raider)).toBeGreaterThan(5.5);
                expect(rangeTo(raider)).toBeLessThan(6.5);
            }
        }
        expect(helm.activeManeuver).not.toBeNull();

        // About half way round.
        expect(Math.abs(gone)).toBeGreaterThan(2.6);
        expect(Math.abs(gone)).toBeLessThan(3.6);

        runShip(200);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.deck.filter(candidate => candidate === card)).toHaveLength(1);

        // Unlike Orbit, it builds no Momentum.
        expect(momentum()).toBe(0);
    });

    it('cannot be played on a friendly ship', () => {
        const { helm, other, playOn } = createRelativeWorld();

        expect(playOn('circleStrafe', other).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
    });

    it('stops as soon as it is called off, or the target is lost', () => {
        const { state, helm, addRaider, runShip, playOn } = createRelativeWorld();
        const raider = addRaider(10, 0);

        playOn('circleStrafe', raider);
        runShip(1000);
        helm.cancelActiveManeuver();
        runShip(100);
        expect(helm.activeManeuver).toBeNull();

        playOn('circleStrafe', raider);
        runShip(1000);
        state.remove(raider);
        runShip(200);
        expect(helm.activeManeuver).toBeNull();
    });
});

describe('Interpose', () => {
    it('holds the point between a friendly ship and the hostile ship closest to it, for 8 seconds', () => {
        const { helm, other, addRaider, place, runShip, playOn, position } = createRelativeWorld();
        expect(cardDefinitions.interpose).toMatchObject({ targetType: 'ship', targetRelationship: 'friendly', system: 'helm', rarity: 'uncommon', parameters: { cost: 2, evasion: 0, duration: 8 } });
        // Only encounters with a friendly ship to cover deal it.
        expect(cardDefinitions.interpose).toMatchObject({ encounterOnly: true });
        expect(getShopCardTypes('helm')).not.toContain('interpose');

        place(other, 4, 0);
        const raider = addRaider(4, 6);
        const { card, played } = playOn('interpose', other);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(8000);

        // It sits 3 units out from the friendly ship, on the line to the raider, facing it.
        runShip(4000);
        expect(position().x).toBeCloseTo(4, 1);
        expect(position().y).toBeCloseTo(3, 1);
        expect(position().angle).toBeCloseTo(-Math.PI / 2, 1);

        // A closer raider takes over, and the ship holds half way between that one and the friendly ship.
        addRaider(4, -3);
        runShip(3300);
        expect(position().x).toBeCloseTo(4, 1);
        expect(position().y).toBeCloseTo(-1.5, 1);

        // The raider that was first is out of the picture, wherever it goes.
        place(raider, 100, 100);
        runShip(900);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.deck.filter(candidate => candidate === card)).toHaveLength(1);
        expect(position().y).toBeCloseTo(-1.5, 1);
    });

    it('stays put when there is no hostile ship', () => {
        const { other, place, runShip, playOn, position, helm } = createRelativeWorld();
        place(other, 4, 0);

        expect(playOn('interpose', other).played).toBe(true);
        runShip(3000);
        expect(helm.activeManeuver).not.toBeNull();
        expect(position()).toMatchObject({ x: 0, y: 0, angle: 0 });
    });

    it('can only be played on friendly ships', () => {
        const { helm, addRaider, ship, playOn } = createRelativeWorld();

        expect(playOn('interpose', addRaider(5, 0)).played).toBe(false);
        expect(playOn('interpose', ship).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
    });

    it('stops as soon as it is called off, or the target is lost', () => {
        const { state, helm, other, addRaider, place, runShip, playOn, position } = createRelativeWorld();
        place(other, 4, 0);
        addRaider(4, 6);

        playOn('interpose', other);
        runShip(1000);
        helm.cancelActiveManeuver();
        runShip(100);
        expect(helm.activeManeuver).toBeNull();
        runShip(1000);
        const stoppedAt = position();
        runShip(2000);
        expect(position().y).toBeCloseTo(stoppedAt.y, 5);

        playOn('interpose', other);
        runShip(1000);
        state.remove(other);
        runShip(200);
        expect(helm.activeManeuver).toBeNull();
    });
});

describe('Interpose blocking shots', () => {
    /** A raider at (4, 6) is shooting at a friendly ship at (4, 0), which the player's ship has just started interposing for, so it sits at (4, 3) in the line of fire. */
    function createScreen() {
        const world = createRelativeWorld();
        const { state, ship, other, place, addRaider, playOn, runShip } = world;
        place(other, 4, 0);
        const raider = addRaider(4, 6);
        playOn('interpose', other);
        runShip(4000);

        const effects: WeaponEffect[] = [];
        vi.spyOn(state, 'broadcastWeaponEffect').mockImplementation((effect) => {
            effects.push(effect);
        });
        // Only where the damage goes matters here, so neither ship takes any, and so neither is destroyed by a few shots.
        const shipDamage = vi.spyOn(ship, 'damage').mockReturnValue(0);
        const otherDamage = vi.spyOn(other, 'damage').mockReturnValue(0);
        const fire = (shooter: AiShip, at: PlayerShip | AiShip) => {
            const card = getCardDefinition('phaserCannon') as EngineWeaponSlotCardDefinition;
            card.fire(state, shooter, at, { cost: 0, damage: 5 }, 100, [], null);
        };

        return { ...world, raider, effects, shipDamage, otherDamage, fire };
    }

    it('has the interposing ship take a shot at the ship it is protecting, when it is in the way', () => {
        const { ship, other, raider, effects, shipDamage, otherDamage, fire } = createScreen();
        expect(other.getSystem('helm').hasEffect('screened')).toBe(true);

        fire(raider, other);

        expect(otherDamage).not.toHaveBeenCalled();
        expect(shipDamage).toHaveBeenCalledOnce();
        expect(effects[0]).toMatchObject({ type: 'shot', targetId: ship.id, intercepted: true });
        expect(effects.find(effect => effect.type === 'impact')).toMatchObject({ targetId: ship.id, intercepted: true });
    });

    it('leaves a shot at the interposing ship itself alone', () => {
        const { ship, raider, shipDamage, fire, effects } = createScreen();

        fire(raider, ship);
        expect(shipDamage).toHaveBeenCalledOnce();
        expect(effects[0]).toMatchObject({ targetId: ship.id, intercepted: undefined });
    });

    it('lets a shot through when the interposing ship is not on the line of fire', () => {
        const { other, raider, place, shipDamage, otherDamage, fire } = createScreen();

        // The raider moves round to the side, so the line to the friendly ship no longer passes the interposing ship.
        place(raider, 12, 0);
        fire(raider, other);
        expect(shipDamage).not.toHaveBeenCalled();
        expect(otherDamage).toHaveBeenCalledOnce();

        // Nor does it block a shot from behind the friendly ship, where it's not between the two.
        otherDamage.mockClear();
        place(raider, 4, -6);
        fire(raider, other);
        expect(shipDamage).not.toHaveBeenCalled();
        expect(otherDamage).toHaveBeenCalledOnce();

        // Or one from a raider closer than the interposing ship is.
        otherDamage.mockClear();
        place(raider, 4, 1);
        fire(raider, other);
        expect(shipDamage).not.toHaveBeenCalled();
        expect(otherDamage).toHaveBeenCalledOnce();
    });

    it('stops blocking once the maneuver ends, or is called off', () => {
        const { other, helm, raider, runShip, shipDamage, otherDamage, fire } = createScreen();

        helm.cancelActiveManeuver();
        runShip(100);
        expect(other.getSystem('helm').hasEffect('screened')).toBe(false);
        fire(raider, other);
        expect(shipDamage).not.toHaveBeenCalled();
        expect(otherDamage).toHaveBeenCalledOnce();
    });

    it('stops blocking once the interposing ship is gone', () => {
        const { state, ship, other, raider, shipDamage, otherDamage, fire } = createScreen();

        state.remove(ship);
        fire(raider, other);
        expect(shipDamage).not.toHaveBeenCalled();
        expect(otherDamage).toHaveBeenCalledOnce();
    });

    it('does nothing for a ship that is not the one being protected', () => {
        const { state, ship, other, raider, place, shipDamage, fire } = createScreen();

        // A third ship that the interposer is not screening, shot at from the same direction.
        const { appearance: _a, faction: _f, ...thirdSetup } = shipSetup(undefined, 4, -3);
        const third = new PlayerShip(state, thirdSetup);
        state.add(third);
        third.startEncounter();
        place(third, 4, -3);
        place(other, 4, 20);
        place(raider, 4, 6);
        const thirdDamage = vi.spyOn(third, 'damage').mockReturnValue(0);

        fire(raider, third);
        expect(shipDamage).not.toHaveBeenCalled();
        expect(thirdDamage).toHaveBeenCalledOnce();
        expect(ship.getSystem('helm').hasEffect('screened')).toBe(false);
    });
});

describe('Shadow', () => {
    it('gets behind the target and stays there, facing it, for 8 seconds', () => {
        const { state, helm, other, addRaider, fly, place, runShip, playOn, position, offsetFrom } = createRelativeWorld();
        expect(cardDefinitions.shadow).toMatchObject({ targetType: 'ship', targetRelationship: 'hostile', system: 'helm', rarity: 'uncommon', parameters: { cost: 2, evasion: 10, duration: 8 } });
        place(other, 0, 40);

        // The raider is heading in the direction of +y.
        const raider = addRaider(5, 0, -Math.PI / 2);
        const { card, played } = playOn('shadow', raider);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(8000);
        expect(helm.evasion).toBe(10);

        runShip(4000);
        expect(offsetFrom(raider).x).toBeCloseTo(0, 1);
        expect(offsetFrom(raider).y).toBeCloseTo(-2.5, 1);
        expect(position().angle).toBeCloseTo(-Math.PI / 2, 1);

        // It keeps up as the raider flies off, and moves round as the raider turns.
        fly(raider, 0, 1, 1);
        runShip(800);
        expect(offsetFrom(raider).x).toBeCloseTo(0, 1);
        expect(offsetFrom(raider).y).toBeCloseTo(-2.5, 1);

        const at = raider.getPosition(state.currentTime);
        place(raider, at.x, at.y, 0);
        runShip(2800);
        expect(offsetFrom(raider).x).toBeCloseTo(-2.5, 1);
        expect(offsetFrom(raider).y).toBeCloseTo(0, 1);
        expect(helm.activeManeuver).not.toBeNull();

        runShip(600);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.deck.filter(candidate => candidate === card)).toHaveLength(1);
    });

    describe('rear arc bonus', () => {
        /** A raider with evasion of its own, which the ship is shadowing, and the chance of the ship's weapon hitting it. */
        function shadowRaider() {
            const world = createRelativeWorld();
            const raider = world.addRaider(5, 0, -Math.PI / 2);
            raider.helmState.evasionModifier = 30;
            const hitChance = () => (world.ship.tacticalState as unknown as { determineAccuracy: (target: GameObject, subTarget: undefined, weaponAccuracy: number) => number })
                .determineAccuracy(raider, undefined, 0);
            return { ...world, raider, hitChance };
        }

        it('ignores the evasion of the target only while within 60 degrees of straight behind it', () => {
            const { helm, ship, raider, place, playOn, runShip, hitChance } = shadowRaider();
            expect(cardDefinitions.shadow).toMatchObject({ parameters: { rearArc: 60 } });

            // Not behind it yet, so its evasion counts.
            expect(hitChance()).toBe(70);
            playOn('shadow', raider);
            expect(helm.hasEffect('shadowing')).toBe(true);
            expect(hitChance()).toBe(70);

            // Once it's behind, the evasion doesn't count.
            runShip(4000);
            expect(hitChance()).toBe(100);

            // Whichever way it turns, the ship doesn't count as behind it until it is, with the edges of the arc at 60 degrees.
            const at = raider.getPosition(ship.helmState.getWorld().currentTime);
            const hitAtBearing = (degrees: number) => {
                const radians = degrees * Math.PI / 180;
                // The ship sits 2.5 units from the raider at the bearing from straight behind it (the raider points along +y, so behind is -y).
                place(ship, at.x + Math.sin(radians) * 2.5, at.y - Math.cos(radians) * 2.5, 0);
                return hitChance();
            };
            expect(hitAtBearing(0)).toBe(100);
            expect(hitAtBearing(55)).toBe(100);
            expect(hitAtBearing(-55)).toBe(100);
            expect(hitAtBearing(65)).toBe(70);
            expect(hitAtBearing(-65)).toBe(70);
            expect(hitAtBearing(90)).toBe(70);
            expect(hitAtBearing(180)).toBe(70);
        });

        it('only counts for the ship being shadowed, and ends with the maneuver', () => {
            const { helm, other, raider, addRaider, playOn, runShip, hitChance } = shadowRaider();
            const second = addRaider(5, 0, -Math.PI / 2);
            second.helmState.evasionModifier = 30;
            const hitSecond = () => (helm.getShip().tacticalState as unknown as { determineAccuracy: (target: GameObject, subTarget: undefined, weaponAccuracy: number) => number })
                .determineAccuracy(second, undefined, 0);

            playOn('shadow', raider);
            runShip(4000);
            expect(hitChance()).toBe(100);
            // The same spot is behind the other raider too, but that isn't the one being shadowed.
            expect(hitSecond()).toBe(70);
            expect(other.helmState.hasEffect('shadowing')).toBe(false);

            helm.cancelActiveManeuver();
            runShip(100);
            expect(helm.hasEffect('shadowing')).toBe(false);
            expect(hitChance()).toBe(70);
        });

        it('lasts only as long as the maneuver, when it runs its course', () => {
            const { helm, raider, playOn, runShip, hitChance } = shadowRaider();

            playOn('shadow', raider);
            runShip(7000);
            expect(helm.hasEffect('shadowing')).toBe(true);
            runShip(1500);
            expect(helm.activeManeuver).toBeNull();
            expect(helm.hasEffect('shadowing')).toBe(false);
            expect(hitChance()).toBe(70);
        });
    });

    it('can only be played on hostile ships', () => {
        const { helm, other, ship, playOn } = createRelativeWorld();

        expect(playOn('shadow', other).played).toBe(false);
        expect(playOn('shadow', ship).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
    });

    it('stops as soon as it is called off, or the target is lost', () => {
        const { state, helm, addRaider, runShip, playOn, position } = createRelativeWorld();
        const raider = addRaider(10, 0);

        playOn('shadow', raider);
        runShip(1000);
        helm.cancelActiveManeuver();
        runShip(100);
        expect(helm.activeManeuver).toBeNull();
        runShip(1000);
        const stoppedAt = position();
        expect(stoppedAt.x).toBeGreaterThan(0.5);
        runShip(2000);
        expect(position().x).toBeCloseTo(stoppedAt.x, 5);

        playOn('shadow', raider);
        runShip(1000);
        state.remove(raider);
        runShip(200);
        expect(helm.activeManeuver).toBeNull();
    });
});

describe('Work the Angle', () => {
    /**
     * A raider at (5, 0) facing +x, with evasion of its own so that the accuracy bonus shows: its port side is towards -y, and its starboard towards +y.
     * The chance of the ship's weapon hitting one of its systems is given too, and a way to play one of the card's options on it.
     */
    function angleWorld() {
        const world = createRelativeWorld();
        const raider = world.addRaider(5, 0, 0);
        raider.helmState.evasionModifier = 30;
        const hitChance = (system: 'helm' | 'tactical' | 'science' | 'engineer') => {
            const subTarget = { id: system, system, aspect: getSideAspect(getDefaultSystemSide(system)!) };
            const base = (world.ship.tacticalState as unknown as { determineAccuracy: (target: GameObject, subTarget: unknown, weaponAccuracy: number) => number })
                .determineAccuracy(raider, subTarget, 0);
            // Each system has its own chance to hit modifier, so leave that out to show what the helm adds.
            return base - raider.getSystem(system).chanceToHitPercentageModifier;
        };
        const playOption = (option: 'workTheAngleBow' | 'workTheAnglePort' | 'workTheAngleStarboard') => {
            world.ship.updateKnownObjects(world.state.currentTime);
            const card = new CardState(world.ship.getCardId(), 'workTheAngle');
            world.helm.addCardToHand(card);
            return { card, played: world.helm.playCard(card.id, option, 'ship', raider.id) !== null };
        };
        return { ...world, raider, hitChance, playOption };
    }

    it('is an uncommon choice of which side of a hostile ship to keep off: its bow, port or starboard', () => {
        expect(cardDefinitions.workTheAngle).toMatchObject({
            targetType: 'choice', rarity: 'uncommon', system: 'helm', cards: ['workTheAngleBow', 'workTheAnglePort', 'workTheAngleStarboard'], parameters: { cost: 2, evasion: 10 },
        });
        for (const option of ['workTheAngleBow', 'workTheAnglePort', 'workTheAngleStarboard'] as const) {
            expect(cardDefinitions[option]).toMatchObject({
                targetType: 'ship', targetRelationship: 'hostile', system: 'helm', parameters: { cost: 2, evasion: 10, duration: 8, range: 4, accuracy: 15, arc: 45 },
            });
        }
        expect(getShopCardTypes('helm')).toContain('workTheAngle');
        expect(getShopCardTypes('helm')).not.toContain('workTheAnglePort');
    });

    it.each([
        ['workTheAngleBow', { x: 4, y: 0 }],
        ['workTheAnglePort', { x: 0, y: -4 }],
        ['workTheAngleStarboard', { x: 0, y: 4 }],
    ] as const)('%s keeps 4 units off that side of the target, facing it, for 8 seconds, wherever it turns', (option, offset) => {
        const { state, helm, raider, place, runShip, playOption, offsetFrom, position } = angleWorld();

        const { card, played } = playOption(option);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(8000);
        expect(helm.evasion).toBe(10);
        expect(helm.hasEffect('workingTheAngle')).toBe(true);

        runShip(6000);
        expect(offsetFrom(raider).x).toBeCloseTo(offset.x, 0);
        expect(offsetFrom(raider).y).toBeCloseTo(offset.y, 0);

        // Getting to the bow, from behind the raider, takes it past the raider, and turning round to face it takes a while longer.
        runShip(1500);
        const at = raider.getPosition(state.currentTime);
        expect(Math.cos(position().angle - determineAngle(position(), at))).toBeCloseTo(1, 2);

        // The raider turning round a quarter turn (to face -y) takes that side round with it.
        place(raider, at.x, at.y, Math.PI / 2);
        helm.extendActiveManeuver(6000);
        runShip(6000);
        expect(offsetFrom(raider).x).toBeCloseTo(offset.y, 0);
        expect(offsetFrom(raider).y).toBeCloseTo(-offset.x, 0);

        helm.cancelActiveManeuver();
        runShip(100);
        expect(helm.hasEffect('workingTheAngle')).toBe(false);
    });

    it('makes shots at systems on that side more accurate, only while the ship is off that side', () => {
        const { state, ship, helm, raider, place, runShip, playOption, hitChance } = angleWorld();

        // With sensors to port and engineering to starboard, as usual.
        expect(hitChance('science')).toBe(70);
        playOption('workTheAnglePort');

        // Not there yet: the ship is off the raider's stern.
        expect(hitChance('science')).toBe(70);

        runShip(6000);
        expect(helm.getWorkedSide(raider)).toBe('port');
        expect(hitChance('science')).toBe(85);
        expect(hitChance('engineer')).toBe(70);
        expect(hitChance('tactical')).toBe(70);
        expect(hitChance('helm')).toBe(70);

        // Within 45 degrees of straight out from the port side counts, and no further.
        const at = raider.getPosition(state.currentTime);
        const hitAtBearing = (degrees: number) => {
            const radians = degrees * Math.PI / 180;
            // Port is -y: the bearing is measured from there, round towards the bow.
            place(ship, at.x + Math.sin(radians) * 4, at.y - Math.cos(radians) * 4, 0);
            return hitChance('science');
        };
        expect(hitAtBearing(0)).toBe(85);
        expect(hitAtBearing(40)).toBe(85);
        expect(hitAtBearing(-40)).toBe(85);
        expect(hitAtBearing(50)).toBe(70);
        expect(hitAtBearing(-50)).toBe(70);
        expect(hitAtBearing(180)).toBe(70);
    });

    it('goes by the side a vulnerability is on, not the side its system is on', () => {
        const { ship, raider, runShip, playOption } = angleWorld();
        const accuracyAt = (aspect: number | null) => (ship.tacticalState as unknown as { determineAccuracy: (target: GameObject, subTarget: unknown, weaponAccuracy: number) => number })
            .determineAccuracy(raider, { id: 'helm:coolantLeak', system: 'helm', aspect, arc: vulnerabilityFacingArc }, 0) - raider.getSystem('helm').chanceToHitPercentageModifier;

        playOption('workTheAnglePort');
        runShip(6000);

        // The engines are at the stern, but this vulnerability in them is on the port side.
        expect(accuracyAt(getSideAspect('port'))).toBe(85);
        expect(accuracyAt(getSideAspect('stern'))).toBe(70);
        expect(accuracyAt(null)).toBe(70);
    });

    it('lets tactical see the bonus, while the ship is off that side', () => {
        const { ship, raider, runShip, playOption } = angleWorld();
        const tactical = ship.tacticalState;

        playOption('workTheAngleStarboard');
        runShip(100);
        expect(tactical.helmWorkedSide).toBe('');
        expect(tactical.helmWorkedSideTargetId).toBe('');

        runShip(6000);
        expect(tactical.helmWorkedSide).toBe('starboard');
        expect(tactical.helmWorkedSideTargetId).toBe(raider.id);
        expect(tactical.helmWorkedSideAccuracy).toBe(15);

        runShip(2500);
        expect(ship.helmState.activeManeuver).toBeNull();
        expect(tactical.helmWorkedSide).toBe('');
        expect(tactical.helmWorkedSideAccuracy).toBe(0);
    });

    it('only counts for the ship whose side it is working, and ends with the maneuver', () => {
        const { helm, other, raider, addRaider, runShip, playOption, hitChance } = angleWorld();
        const second = addRaider(5, 0, 0);

        playOption('workTheAnglePort');
        runShip(6000);
        expect(helm.getWorkedSide(raider)).toBe('port');
        expect(helm.getWorkedSide(second)).toBeNull();
        expect(other.helmState.hasEffect('workingTheAngle')).toBe(false);

        runShip(2500);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.hasEffect('workingTheAngle')).toBe(false);
        expect(helm.getWorkedSide(raider)).toBeNull();
        expect(hitChance('science')).toBe(70);
    });

    it('can only be played on hostile ships', () => {
        const { helm, other, ship } = angleWorld();
        for (const target of [other, ship]) {
            const card = new CardState(ship.getCardId(), 'workTheAngle');
            helm.addCardToHand(card);
            expect(helm.playCard(card.id, 'workTheAnglePort', 'ship', target.id)).toBeNull();
        }
        expect(helm.activeManeuver).toBeNull();
    });
});

describe('Overdrive', () => {
    it('is a rare card with no target that flies nowhere, and lasts 15 seconds', () => {
        const { helm, play, effectLevel, momentum, run } = createRelativeWorld();
        expect(cardDefinitions.overdrive).toMatchObject({ targetType: 'no-target', rarity: 'rare', system: 'helm', parameters: { cost: 1, duration: 15, momentum: 1, flux: 1 } });
        expect(getCardDefinition('overdrive').synergy).toEqual({ provides: ['momentum', 'flux'] });

        expect(play('overdrive').played).toBe(true);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.hasEffect('overdrive')).toBe(true);
        expect(momentum()).toBe(0);
        expect(effectLevel('helm', 'flux')).toBe(0);

        run(15_100);
        expect(helm.hasEffect('overdrive')).toBe(false);
    });

    it('has each maneuver started while it lasts add a level of Momentum, and a level of Flux on the helm', () => {
        const { helm, play, effectLevel, momentum, runUntilManeuverEnds } = createRelativeWorld();
        expect(play('overdrive').played).toBe(true);

        expect(play('slowAndSteady', '3,0').played).toBe(true);
        expect(momentum()).toBe(1);
        expect(effectLevel('helm', 'flux')).toBe(1);

        // Following straight on with a Momentum card adds a level of its own, as well.
        runUntilManeuverEnds();
        expect(play('zigZag', '9,0').played).toBe(true);
        expect(momentum()).toBe(3);
        expect(effectLevel('helm', 'flux')).toBe(2);
        expect(helm.hasEffect('overdrive')).toBe(true);
    });

    it('stops adding anything once it ends', () => {
        const { helm, play, effectLevel, momentum, run } = createRelativeWorld();
        expect(play('overdrive').played).toBe(true);
        run(15_100);

        expect(play('slowAndSteady', '3,0').played).toBe(true);
        expect(momentum()).toBe(0);
        expect(effectLevel('helm', 'flux')).toBe(0);
        expect(helm.hasEffect('overdrive')).toBe(false);
    });
});

describe('Juke', () => {
    it('is a helm card that wants Momentum, and cannot be played with less than 2', () => {
        const { helm, play, momentum } = createRelativeWorld();
        expect(cardDefinitions.juke).toMatchObject({ targetType: 'no-target', system: 'helm', parameters: { cost: 1, evasion: 40, momentumCost: 2, distance: 1.5 } });
        expect(cardDefinitions.juke).not.toHaveProperty('rarity');
        expect(getCardDefinition('juke').synergy).toEqual({ wants: ['momentum'] });

        helm.adjustEffectLevel('momentum', 1);
        expect(play('juke').played).toBe(false);
        expect(momentum()).toBe(1);
        expect(helm.activeManeuver).toBeNull();
    });

    it('sidesteps 1.5 units away from the nearest hostile, spending 2 Momentum, and ends facing the way it started', () => {
        const { helm, play, addRaider, runShip, position, momentum } = createRelativeWorld();
        addRaider(5, -5);
        helm.adjustEffectLevel('momentum', 3);

        expect(play('juke').played).toBe(true);
        expect(momentum()).toBe(1);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(600);

        runShip(700);
        expect(helm.activeManeuver).toBeNull();
        const end = position();
        expect(end.x).toBeCloseTo(0, 3);
        expect(end.y).toBeCloseTo(1.5, 3);
        expect(end.angle).toBeCloseTo(0, 3);
    });

    it('makes every ship aiming at it lose its aim, and leaves aim on other ships alone', () => {
        const { helm, ship, other, play, addRaider } = createRelativeWorld();
        const raider = addRaider(8, 0);
        const tactical = raider.tacticalState;
        expect(tactical.slots.length).toBeGreaterThan(0);
        expect(tactical.addLock(ship, 3)).toBe(true);
        tactical.slots[0].aimStartTimes.set(ship.id, 0);
        tactical.slots[0].aimStartTimes.set(other.id, 0);
        helm.adjustEffectLevel('momentum', 2);

        expect(play('juke').played).toBe(true);
        expect(tactical.lockLevel).toBe(0);
        expect(tactical.lockTargetId).toBe('');
        expect(tactical.slots[0].aimStartTimes.has(ship.id)).toBe(false);
        expect(tactical.slots[0].aimStartTimes.has(other.id)).toBe(true);
    });
});

describe('Snap Roll', () => {
    /** A world with a raider placed, the ship under way on a Slow & Steady to a point ahead, and half a second gone, ready to have that cut short. */
    function createManeuveringWorld(raiderAt: [number, number]) {
        const world = createRelativeWorld();
        world.addRaider(...raiderAt);
        expect(world.play('slowAndSteady', '8,0').played).toBe(true);
        world.runShip(500);
        return world;
    }

    it('is a common helm card that provides Momentum, for 1 power', () => {
        expect(cardDefinitions.snapRoll).toMatchObject({ targetType: 'no-target', system: 'helm', parameters: { cost: 1, evasion: 35, distance: 2, momentum: 1 } });
        expect(cardDefinitions.snapRoll).not.toHaveProperty('rarity');
        expect(getCardDefinition('snapRoll').synergy).toEqual({ provides: ['momentum'] });
        expect(getShopCardTypes('helm')).toContain('snapRoll');
    });

    it('cannot be played with no maneuver being flown', () => {
        const { helm, play, momentum } = createRelativeWorld();

        expect(play('snapRoll').played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
        expect(momentum()).toBe(0);
    });

    it('replaces the maneuver being flown, flipping round for 0.9 seconds, hard to hit', () => {
        const { helm, play, maneuverDuration, momentum } = createManeuveringWorld([5, -5]);
        const interrupted = helm.activeManeuver!.card;

        const { card, played } = play('snapRoll');
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(maneuverDuration()).toBe(900);
        expect(helm.hand.includes(interrupted)).toBe(true);

        // Its 35, and 3 for the level of Momentum it gained.
        expect(momentum()).toBe(1);
        expect(helm.evasion).toBe(38);
    });

    it('counts as the maneuver it cuts short ending, so gains a level of Momentum', () => {
        const { play, momentum } = createManeuveringWorld([5, -5]);
        expect(momentum()).toBe(0);

        expect(play('snapRoll').played).toBe(true);
        expect(momentum()).toBe(1);
    });

    it('is not what replacing a maneuver with another one does, which earns nothing', () => {
        const { helm, play, momentum } = createManeuveringWorld([5, -5]);

        expect(play('slowAndSteady', '8,3').played).toBe(true);
        expect(momentum()).toBe(0);
        expect(helm.followOn).toBeNull();
    });

    it('opens the follow-on window when it finishes, though it is short, so the next Momentum card gains a level', () => {
        const { helm, play, runShip, momentum } = createManeuveringWorld([5, -5]);
        play('snapRoll');

        runShip(1000);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.followOn).not.toBeNull();

        expect(play('zigZag', '9,0').played).toBe(true);
        expect(momentum()).toBe(2);
    });

    it('does not follow on once the window has run out', () => {
        const { helm, play, runShip, momentum } = createManeuveringWorld([5, -5]);
        play('snapRoll');
        runShip(1000 + 2200);
        expect(helm.followOn).toBeNull();

        expect(play('zigZag', '9,0').played).toBe(true);
        expect(momentum()).toBe(1);
    });

    it('gains nothing for cutting short another Snap Roll, which is too short to follow on from', () => {
        const { helm, play, momentum } = createManeuveringWorld([5, -5]);
        play('snapRoll');
        expect(momentum()).toBe(1);

        expect(play('snapRoll').played).toBe(true);
        expect(helm.activeManeuver).not.toBeNull();
        expect(momentum()).toBe(1);
    });

    /**
     * Has the ship fly on the given way at the given speed, facing along the x axis, for half a second, then plays Snap Roll and flies that out.
     * Says where the ship was and where it ended up, and the path of the Snap Roll.
     */
    function flipWhileFlying(raiders: [number, number][], direction: [number, number], speed = 1.5) {
        const world = createRelativeWorld();
        raiders.forEach(raider => world.addRaider(...raider));
        expect(world.play('slowAndSteady', '8,0').played).toBe(true);
        world.fly(world.ship, direction[0], direction[1], speed);
        world.runShip(500);

        const before = world.position();
        expect(world.play('snapRoll').played).toBe(true);
        const flip = world.ship.motion.map(keyframe => ({ x: keyframe.x, y: keyframe.y, angle: keyframe.angle }));
        world.runShip(1000);
        return { before, after: world.position(), flip };
    }

    /** How far two angles are apart, going the shortest way round. */
    const angleBetween = (a: number, b: number) => Math.abs(clampAngle(a - b));

    it('flips round to face back the way the ship is going, sliding on that way as it slows to a stop', () => {
        // Going along x at 1.5 units a second, it slows evenly to a stop over 0.9 seconds, so slides on 0.675 units.
        const { before, after } = flipWhileFlying([], [1, 0]);
        expect(after.x).toBeCloseTo(before.x + 1.5 * 0.9 / 2, 2);
        expect(after.y).toBeCloseTo(before.y, 3);
        expect(angleBetween(after.angle, Math.PI)).toBeLessThan(1e-6);
    });

    it('faces back along the way the ship is going, not the way it faced', () => {
        // The ship faces along x but is flying along y (down the screen), so it ends facing up the screen, sliding on down it.
        const { before, after } = flipWhileFlying([], [0, 1]);
        expect(after.x).toBeCloseTo(before.x, 3);
        expect(after.y).toBeGreaterThan(before.y + 0.5);
        expect(angleBetween(after.angle, Math.PI / 2)).toBeLessThan(1e-6);
    });

    it('slides on no further than its distance, however fast the ship was going', () => {
        const { before, after } = flipWhileFlying([], [1, 0], 6);
        expect(after.x).toBeCloseTo(before.x + 2, 2);
    });

    // A ship's angle increases as it turns left (to port), which is up the screen for one facing along x.
    // Each world is only good for one flip, as ships are added to the same state.
    const middleAngle = (flip: { angle: number }[]) => flip[Math.floor(flip.length / 2)].angle;

    it('turns through the side the nearest hostile ship is on, ignoring one that is further off', () => {
        expect(middleAngle(flipWhileFlying([[5, -5], [5, 30]], [1, 0]).flip)).toBeGreaterThan(0.5);
    });

    it('turns the other way if the nearest hostile ship is on the other side', () => {
        expect(middleAngle(flipWhileFlying([[5, 5], [5, -30]], [1, 0]).flip)).toBeLessThan(-0.5);
    });

    it('flips round on the spot to face back the way the ship faced, if it is hardly moving', () => {
        const { helm, play, addRaider, runShip, position } = createRelativeWorld();
        addRaider(5, -5);
        expect(play('pivot', '0,5').played).toBe(true);
        runShip(500);
        expect(helm.activeManeuver).not.toBeNull();

        const before = position();
        expect(play('snapRoll').played).toBe(true);
        runShip(1000);
        const after = position();

        expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(0.01);
        expect(angleBetween(after.angle, before.angle + Math.PI)).toBeLessThan(1e-6);
    });
});

describe('Pirouette', () => {
    it('is a rare helm card for hostile ships that needs, and spends, 3 Momentum, drawing a card', () => {
        const { ship, helm, addRaider, playOn, momentum } = createRelativeWorld();
        expect(cardDefinitions.pirouette).toMatchObject({ targetType: 'ship', targetRelationship: 'hostile', rarity: 'rare', system: 'helm', parameters: { cost: 2, evasion: 30, momentumCost: 3, radius: 2 } });
        expect(getCardDefinition('pirouette').synergy).toEqual({ wants: ['momentum'] });
        const raider = addRaider(8, 0);

        helm.adjustEffectLevel('momentum', 2);
        expect(playOn('pirouette', raider).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
        expect(momentum()).toBe(2);

        helm.adjustEffectLevel('momentum', 2);
        helm.deck.push(new CardState(ship.getCardId(), 'strafe'));
        const handBefore = helm.hand.length;
        const { card, played } = playOn('pirouette', raider);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(momentum()).toBe(1);
        expect(helm.hand).toHaveLength(handBefore + 1);
        // Its own 30, and 3 for the level of Momentum left.
        expect(helm.evasion).toBe(30 + 3);
    });

    /** Plays Pirouette on a raider 8 units to the right, facing the given way, with the ship set up by `setUp`, and returns how far up and down the screen the ship went. */
    const pirouetteRound = (raiderAngle: number, setUp?: (world: ReturnType<typeof createRelativeWorld>) => void) => {
        const world = createRelativeWorld();
        const { helm, addRaider, playOn, runShip, position, rangeTo } = world;
        const raider = addRaider(8, 0, raiderAngle);
        helm.adjustEffectLevel('momentum', 3);
        setUp?.(world);

        expect(playOn('pirouette', raider).played).toBe(true);
        let lowest = 0;
        let highest = 0;
        let closest = Infinity;
        while (helm.activeManeuver) {
            runShip(100);
            const at = position();
            lowest = Math.min(lowest, at.y);
            highest = Math.max(highest, at.y);
            closest = Math.min(closest, rangeTo(raider));
            if (at.x > 6.5) {
                // Once it's in close, it keeps facing the raider.
                expect(Math.abs(clampAngle(at.angle - determineAngle(at, { x: 8, y: 0 })))).toBeLessThan(0.35);
            }
        }

        return { lowest, highest, closest, end: position() };
    };

    it('darts in to 2 units, swings half way round the target facing it, and stops on the side of it opposite where it started, whichever way the target faces', () => {
        for (const raiderAngle of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
            // Sitting still and facing straight at the raider, nothing picks a way round, so it goes down the screen.
            const { lowest, highest, closest, end } = pirouetteRound(raiderAngle);
            expect(lowest).toBeLessThan(-1.7);
            expect(highest).toBeLessThan(0.3);
            expect(closest).toBeGreaterThan(1.6);
            expect(end.x).toBeCloseTo(10, 0);
            expect(end.y).toBeCloseTo(0, 0);
            expect(Math.abs(clampAngle(end.angle - Math.PI))).toBeLessThan(0.3);
        }
    });

    it('goes round whichever way the ship is already moving round the target', () => {
        const goingUp = pirouetteRound(Math.PI / 2, ({ ship, fly }) => fly(ship, 0, 1, 1));
        expect(goingUp.highest).toBeGreaterThan(1.7);
        expect(goingUp.lowest).toBeGreaterThan(-0.3);

        const goingDown = pirouetteRound(Math.PI / 2, ({ ship, fly }) => fly(ship, 0, -1, 1));
        expect(goingDown.lowest).toBeLessThan(-1.7);
    });

    it("goes round the way the ship faces off the line to the target, when it's not moving round it", () => {
        // A ship's angle goes the opposite way round to Math.atan2's, so this faces down and to the right, towards larger y.
        const { highest, lowest } = pirouetteRound(Math.PI / 2, ({ ship, place }) => place(ship, 0, 0, -Math.PI / 4));
        expect(highest).toBeGreaterThan(1.7);
        expect(lowest).toBeGreaterThan(-0.3);
    });

    it('cannot be played on a friendly ship', () => {
        const { helm, other, playOn, momentum } = createRelativeWorld();
        helm.adjustEffectLevel('momentum', 3);

        expect(playOn('pirouette', other).played).toBe(false);
        expect(momentum()).toBe(3);
    });
});

describe('Attack Run', () => {
    /** A ship as `createRelativeWorld` makes, with a raider 6 units ahead of it facing the given way, and the power that tactical has to start with. */
    function createRunningShip(raiderAngle = Math.PI) {
        const world = createRelativeWorld();
        leaveNoPowerToSpare(world.helm, 3);
        const raider = world.addRaider(6, 0, raiderAngle);
        const tactical = world.ship.tacticalState;
        tactical.adjustPowerLevel(-3);
        return { ...world, raider, tactical };
    }

    it('passes alongside the target, facing it, then goes round behind it, and gives tactical 1 more power as it does', () => {
        // The raider faces the ship, so the ship is in front of it, and on its left (the raider's left is down the screen).
        const { helm, tactical, raider, playOn, runShip, position } = createRunningShip(Math.PI);
        expect(cardDefinitions.attackRun).toMatchObject({ targetType: 'ship', targetRelationship: 'hostile', system: 'helm', rarity: 'uncommon', parameters: { cost: 3, evasion: 15, duration: 8, power: 1, passDistance: 2.5 } });
        expect(getCardDefinition('attackRun').synergy).toBeUndefined();
        const startingPower = tactical.powerLevel;

        const { card, played } = playOn('attackRun', raider);
        expect(played).toBe(true);
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(8000);
        expect(helm.evasion).toBe(15);
        expect(tactical.powerLevel).toBe(startingPower + 1);

        // It passes 2.5 units to the side of the raider, facing it the whole way.
        let closestToAlongside = Infinity;
        while (helm.activeManeuver) {
            runShip(100);
            const at = position();
            closestToAlongside = Math.min(closestToAlongside, Math.hypot(at.x - 6, at.y - 2.5));
            expect(Math.abs(clampAngle(at.angle - determineAngle(at, { x: 6, y: 0 })))).toBeLessThan(0.6);
        }
        expect(closestToAlongside).toBeLessThan(0.8);

        // It ends 2.5 units behind the raider, facing it.
        expect(position().x).toBeCloseTo(8.5, 1);
        expect(position().y).toBeCloseTo(0, 1);
        expect(Math.abs(clampAngle(position().angle - Math.PI))).toBeLessThan(0.2);
        expect(helm.deck.includes(card)).toBe(true);
        expect(tactical.hasEffect('attackRun')).toBe(false);
        expect(tactical.powerLevel).toBe(startingPower);
    });

    it('passes on the other side of a target it is to the right of', () => {
        const { raider, helm, playOn, runShip, position } = createRunningShip(0.5 + Math.PI);

        playOn('attackRun', raider);
        let lowest = Infinity;
        while (helm.activeManeuver) {
            runShip(100);
            lowest = Math.min(lowest, position().y);
        }
        expect(lowest).toBeLessThan(-1.5);
    });

    it('goes straight round behind a target it is already behind', () => {
        const { raider, helm, playOn, runShip, position } = createRunningShip(0);

        playOn('attackRun', raider);
        let furthestOut = 0;
        while (helm.activeManeuver) {
            runShip(100);
            furthestOut = Math.max(furthestOut, Math.abs(position().y));
        }
        expect(furthestOut).toBeLessThan(0.01);
        expect(position().x).toBeCloseTo(3.5, 1);
    });

    it('stops giving tactical power the moment it is called off', () => {
        const { helm, tactical, raider, playOn, runShip } = createRunningShip();
        const startingPower = tactical.powerLevel;

        playOn('attackRun', raider);
        runShip(1000);
        helm.cancelActiveManeuver();
        runShip(100);

        expect(helm.activeManeuver).toBeNull();
        expect(tactical.hasEffect('attackRun')).toBe(false);
        expect(tactical.powerLevel).toBe(startingPower);
    });

    it('is called off, with the power, when the target is lost', () => {
        const { state, helm, tactical, raider, playOn, runShip } = createRunningShip();
        const startingPower = tactical.powerLevel;

        playOn('attackRun', raider);
        runShip(1000);
        state.remove(raider);
        runShip(200);

        expect(helm.activeManeuver).toBeNull();
        expect(tactical.powerLevel).toBe(startingPower);
    });

    it('does not pile up power when another maneuver replaces it', () => {
        const { tactical, raider, playOn, runShip, play } = createRunningShip();
        const startingPower = tactical.powerLevel;

        playOn('attackRun', raider);
        runShip(1000);
        expect(playOn('attackRun', raider).played).toBe(true);
        expect(tactical.powerLevel).toBe(startingPower + 1);

        expect(play('burn', '10,10').played).toBe(true);
        expect(tactical.powerLevel).toBe(startingPower);
    });

    it('cannot be played on a friendly ship, or the ship itself', () => {
        const { ship, other, helm, tactical, playOn } = createRunningShip();
        const startingPower = tactical.powerLevel;

        expect(playOn('attackRun', other).played).toBe(false);
        expect(playOn('attackRun', ship).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
        expect(tactical.hasEffect('attackRun')).toBe(false);
        expect(tactical.powerLevel).toBe(startingPower);
    });

    it('is left alone by the AI', () => {
        expect(getCardEvaluator('attackRun')).toBeUndefined();
    });
});

describe('Hold Fast', () => {
    /** A world as `createRelativeWorld` makes, with a raider to the side that the ship can lock on to, and the other ship set to be harder to hit, so accuracy shows. */
    function createHoldingShip() {
        const world = createRelativeWorld();
        const raider = world.addRaider(0, -10);
        world.other.helmState.evasionModifier = 30;
        return { ...world, raider };
    }

    it('is an uncommon card that takes no target, wants a steady platform, and is sold', () => {
        expect(cardDefinitions.holdFast).toMatchObject({ targetType: 'no-target', system: 'helm', rarity: 'uncommon', parameters: { cost: 1, duration: 6, accuracy: 10 } });
        expect(getCardDefinition('holdFast').synergy).toEqual({ wants: ['steadyPlatform'] });
        expect(getShopCardTypes('helm')).toContain('holdFast');
        expect(getCardEvaluator('holdFast')).toBeUndefined();
    });

    it('is wanted by every Gun Platform maneuver, as they all provide a steady platform', () => {
        for (const type of ['pivot', 'strafe', 'broadside', 'lockOn', 'standOff', 'whipRound'] as const) {
            expect(getCardDefinition(type).synergy?.provides, type).toContain('steadyPlatform');
        }
    });

    it('cannot be played with no maneuver being flown', () => {
        const { helm, play } = createHoldingShip();

        expect(helm.flyingSteadyPlatform).toBe(false);
        expect(play('holdFast').played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
    });

    it('cannot be played during a maneuver that is not a Gun Platform one', () => {
        const { helm, play, effectLevel } = createHoldingShip();

        expect(play('burn', '6,0').played).toBe(true);
        expect(helm.flyingSteadyPlatform).toBe(false);
        const endTime = helm.activeManeuver!.endTime;

        expect(play('holdFast').played).toBe(false);
        expect(helm.activeManeuver!.endTime).toBe(endTime);
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
    });

    it('is no longer playable once the Gun Platform maneuver has ended', () => {
        const { helm, play, runShip } = createHoldingShip();

        play('pivot', '0,6');
        expect(helm.flyingSteadyPlatform).toBe(true);
        runShip(1200);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.flyingSteadyPlatform).toBe(false);
        expect(play('holdFast').played).toBe(false);
    });

    it('makes Lock On last 6 seconds longer, and the weapons 10% more accurate on top of its 20%, until it ends', () => {
        const { ship, other, helm, playOn, play, runShip, position, effectLevel, accuracy, raider } = createHoldingShip();

        const { card } = playOn('lockOn', raider);
        expect(accuracy(ship, other)).toBe(90);
        runShip(1000);

        expect(play('holdFast').played).toBe(true);
        // The lock carries on, rather than being replaced.
        expect(helm.activeManeuver!.card).toBe(card);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(14000);
        expect(effectLevel('helm', 'holdingSteady')).toBe(30);
        expect(accuracy(ship, other)).toBe(100);

        // Still turned onto the raider, and steady, after the 8 seconds it would have lasted.
        runShip(8000);
        expect(helm.activeManeuver).not.toBeNull();
        expect(position().angle).toBeCloseTo(Math.PI / 2, 2);
        expect(effectLevel('helm', 'holdingSteady')).toBe(30);

        runShip(4800);
        expect(helm.activeManeuver).not.toBeNull();
        runShip(400);
        expect(helm.activeManeuver).toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
        expect(accuracy(ship, other)).toBe(70);
    });

    it('makes Stand Off last 6 seconds longer, still keeping its distance', () => {
        const { helm, addRaider, fly, runShip, playOn, play, rangeTo, effectLevel } = createHoldingShip();
        const raider = addRaider(6, 0);
        fly(raider, -1, 0, 0.5);

        playOn('standOff', raider);
        runShip(1000);
        expect(play('holdFast').played).toBe(true);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(15000);
        expect(effectLevel('helm', 'holdingSteady')).toBe(10);

        // Past the original 9 seconds, it's still keeping its distance.
        runShip(9000);
        expect(helm.activeManeuver).not.toBeNull();
        expect(rangeTo(raider)).toBeGreaterThan(7.5);

        runShip(5200);
        expect(helm.activeManeuver).toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
    });

    it('stacks, adding another 6 seconds and another 10% each time it is played', () => {
        const { helm, playOn, play, runShip, effectLevel, raider } = createHoldingShip();

        playOn('lockOn', raider);
        runShip(500);
        play('holdFast');
        runShip(500);
        play('holdFast');
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(20000);
        expect(effectLevel('helm', 'holdingSteady')).toBe(40);

        // The effect doesn't run out ahead of the maneuver.
        runShip(18500);
        expect(helm.activeManeuver).not.toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(40);
        runShip(600);
        expect(helm.activeManeuver).toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
    });

    it.each([
        ['pivot', '0,6'],
        ['strafe', '3,0'],
        ['broadside', '8,0'],
    ] as const)('holds the ship still for 6 seconds after %s gets it there, and only then finishes the maneuver', (type, location) => {
        const { helm, play, runShip, position, effectLevel } = createHoldingShip();

        expect(play(type, location).played).toBe(true);
        const flightTime = helm.activeManeuver!.endTime - helm.activeManeuver!.startTime;
        expect(play('holdFast').played).toBe(true);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBe(flightTime + 6000);
        expect(effectLevel('helm', 'holdingSteady')).toBe(10);
        // Playing it isn't starting another maneuver, so it gains no Momentum.
        expect(effectLevel('helm', 'momentum')).toBe(0);

        // Once it has arrived, it doesn't move or turn until the hold ends, and no follow-on window has opened.
        runShip(flightTime + 200);
        const arrived = position();
        expect(helm.activeManeuver).not.toBeNull();
        expect(helm.followOn).toBeNull();

        runShip(5000);
        expect(position()).toMatchObject({ x: arrived.x, y: arrived.y });
        expect(position().angle).toBeCloseTo(arrived.angle, 6);
        expect(helm.activeManeuver).not.toBeNull();
        expect(helm.followOn).toBeNull();

        runShip(1000);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.followOn).not.toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
    });

    it('can be played partway through a maneuver', () => {
        const { helm, play, runShip } = createHoldingShip();

        play('broadside', '8,0');
        runShip(2000);
        expect(play('holdFast').played).toBe(true);
        runShip(20_000);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.flyingSteadyPlatform).toBe(false);
    });
});

describe('Whip Round', () => {
    /** A world as `createRelativeWorld` makes, with a raider to the side and an empty hand, a full deck, and the given Momentum. */
    function createComingAboutShip(level: number) {
        const world = createRelativeWorld();
        const raider = world.addRaider(0, -10);
        world.helm.adjustEffectLevel('momentum', level);
        world.helm.hand.splice(0, world.helm.hand.length);
        for (let index = 0; index < 5; index++) {
            world.helm.deck.push(new CardState(world.ship.getCardId(), 'strafe'));
        }
        world.other.helmState.evasionModifier = 30;
        return { ...world, raider };
    }

    it('is an uncommon card for hostile ships that needs Momentum, provides a steady platform and wants Momentum', () => {
        expect(cardDefinitions.whipRound).toMatchObject({
            targetType: 'ship',
            targetRelationship: 'hostile',
            system: 'helm',
            rarity: 'uncommon',
            parameters: { cost: 2, evasion: 0, minMomentum: 1, baseDuration: 2, durationPerMomentum: 1, accuracyPerMomentum: 5 },
        });
        expect(getCardDefinition('whipRound').synergy).toEqual({ provides: ['steadyPlatform'], wants: ['momentum'] });
        expect(getShopCardTypes('helm')).toContain('whipRound');
    });

    it('cannot be played with no Momentum', () => {
        const { helm, playOn, raider, momentum } = createComingAboutShip(0);

        expect(playOn('whipRound', raider).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
        expect(momentum()).toBe(0);
    });

    it('cannot be played on a friendly ship', () => {
        const { helm, other, playOn, momentum } = createComingAboutShip(2);

        expect(playOn('whipRound', other).played).toBe(false);
        expect(helm.activeManeuver).toBeNull();
        expect(momentum()).toBe(2);
    });

    it('spends all the Momentum, and draws a card', () => {
        const { helm, playOn, raider, momentum } = createComingAboutShip(4);

        const { card, played } = playOn('whipRound', raider);
        expect(played).toBe(true);
        expect(momentum()).toBe(0);
        // The card played is flown, not held: the one card in the hand is the one drawn.
        expect(helm.hand).toHaveLength(1);
        expect(helm.hand[0]).not.toBe(card);
        expect(helm.activeManeuver!.card).toBe(card);
    });

    it('snaps round to face the target faster than Pivot turns, then holds it in its sights without moving', () => {
        const { state, playOn, raider, runShip, position } = createComingAboutShip(1);

        playOn('whipRound', raider);
        // A quarter turn at 135 degrees a second takes two thirds of a second: Pivot takes a whole second.
        runShip(900);
        expect(position().angle).toBeCloseTo(Math.PI / 2, 1);
        expect(position()).toMatchObject({ x: 0, y: 0 });

        // It keeps its nose on the raider as it moves.
        raider.setMotion(new MotionKeyframe(state.currentTime, 10, 0, 0));
        runShip(1500);
        expect(position().angle).toBeCloseTo(0, 2);
        expect(position()).toMatchObject({ x: 0, y: 0 });
    });

    it.each([1, 3, 5])('holds for 2 seconds, plus 1 for each of the %i level(s) spent, once it has come round', (levels) => {
        const { helm, playOn, raider, maneuverDuration, runShip } = createComingAboutShip(levels);

        playOn('whipRound', raider);
        const turnTime = 2000 / 3;
        const duration = turnTime + (2 + levels) * 1000;
        expect(maneuverDuration()).toBeCloseTo(duration, 3);

        runShip(duration - 200);
        expect(helm.activeManeuver).not.toBeNull();
        runShip(400);
        expect(helm.activeManeuver).toBeNull();
    });

    it.each([1, 3, 5])('makes the weapons 5% more accurate for each of the %i level(s) spent, until it ends', (levels) => {
        const { ship, other, helm, playOn, raider, effectLevel, accuracy, runShip, maneuverDuration } = createComingAboutShip(levels);
        expect(accuracy(ship, other)).toBe(70);

        playOn('whipRound', raider);
        const duration = maneuverDuration();
        expect(effectLevel('helm', 'holdingSteady')).toBe(5 * levels);
        expect(accuracy(ship, other)).toBe(70 + 5 * levels);

        runShip(duration + 200);
        expect(helm.activeManeuver).toBeNull();
        expect(effectLevel('helm', 'holdingSteady')).toBe(0);
        expect(accuracy(ship, other)).toBe(70);
    });

    it('can be extended by Hold Fast', () => {
        const { helm, play, playOn, raider, maneuverDuration, effectLevel } = createComingAboutShip(2);

        playOn('whipRound', raider);
        const duration = maneuverDuration();
        expect(play('holdFast').played).toBe(true);
        expect(maneuverDuration()).toBe(duration + 6000);
        expect(effectLevel('helm', 'holdingSteady')).toBe(20);
        expect(helm.activeManeuver!.card.type).toBe('whipRound');
    });
});
