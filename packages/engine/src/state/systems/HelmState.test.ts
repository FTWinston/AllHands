import { helmSpeedPerSparePower } from 'common-data/features/ships/utils/powerLevel';
import { CardState } from 'src/state/CardState';
import { PlayerShip } from 'src/state/PlayerShip';
import { shipSetup, setupGameRoom } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import { momentumDecayInterval, momentumWindow } from './HelmState';

const rooms = setupGameRoom();

function createMovingShip() {
    const state = rooms.createState();
    const { appearance: _a, faction: _f, ...setup } = shipSetup(undefined, 0, 0);
    setup.helm = { ...setup.helm, cards: ['slowAndSteady'], initialHandSize: 1 };
    const ship = new PlayerShip(state, setup);
    state.add(ship);
    ship.startEncounter();

    // Already facing +x, so this moves straight there without rotating first.
    const card = ship.helmState.hand[0];
    expect(ship.helmState.playCard(card.id, card.type, 'location', '40,0')).not.toBeNull();
    expect(ship.helmState.activeManeuver).not.toBeNull();

    return { state, ship };
}

describe('HelmState', () => {
    it('slows to a stop over 0.75s when a maneuver is cancelled, starting from where the ship is', () => {
        const { state, ship } = createMovingShip();
        for (let t = 0; t < 10_000; t += 100) {
            state.tick(100);
        }
        const cancelTime = state.currentTime;
        const before = ship.getPosition(cancelTime);
        const uninterrupted = ship.getPosition(cancelTime + 750);
        expect(before.x).toBeGreaterThan(1);

        ship.helmState.cancelActiveManeuver();
        state.tick(0);
        expect(ship.helmState.activeManeuver).toBeNull();

        // No jump at the moment of cancelling.
        const atCancel = ship.getPosition(cancelTime);
        expect(atCancel.x).toBeCloseTo(before.x);
        expect(atCancel.y).toBeCloseTo(before.y);

        // Still drifts forward while slowing, but less far than it would have gone.
        const stopped = ship.getPosition(cancelTime + 750);
        expect(stopped.x).toBeGreaterThan(before.x + 0.1);
        expect(stopped.x).toBeLessThan(uninterrupted.x);

        // Then stays put.
        expect(ship.getPosition(cancelTime + 5000).x).toBeCloseTo(stopped.x);
    });

    it('slows to a stop when the helm is put out, rather than finishing the maneuver it was flying', () => {
        const { state, ship } = createMovingShip();
        for (let t = 0; t < 10_000; t += 100) {
            state.tick(100);
        }
        const hitTime = state.currentTime;
        const before = ship.getPosition(hitTime);
        expect(before.x).toBeLessThan(20);

        // Every helm card damaged, the one being flown included.
        ship.helmState.adjustHealth(-ship.helmState.health);
        expect(ship.helmState.health).toBe(0);
        state.tick(0);
        expect(ship.helmState.activeManeuver).toBeNull();

        // It drifts a little as it slows, and gets nowhere near where it was going.
        const stopped = ship.getPosition(hitTime + 750);
        expect(stopped.x).toBeGreaterThan(before.x);
        expect(stopped.x).toBeLessThan(before.x + 2);
        expect(ship.getPosition(hitTime + 60_000).x).toBeCloseTo(stopped.x);
    });

    it('carries on with a maneuver while the helm is only damaged', () => {
        const { state, ship } = createMovingShip();
        ship.helmState.addDeckCard(ship.helmState.hand[0]?.cloneCard() ?? ship.helmState.activeManeuver!.card.cloneCard());
        for (let t = 0; t < 10_000; t += 100) {
            state.tick(100);
        }

        ship.helmState.adjustHealth(-1);
        expect(ship.helmState.health).toBeGreaterThan(0);
        state.tick(0);

        expect(ship.helmState.activeManeuver).not.toBeNull();
    });
});

/** A ship at the origin, facing +x, holding a Slow & Steady (which comes back to the hand each time it's played) and a Strafe. */
function createShip() {
    const state = rooms.createState();
    const { appearance: _a, faction: _f, ...setup } = shipSetup(undefined, 0, 0);
    setup.helm = { ...setup.helm, cards: ['slowAndSteady', 'strafe'], initialHandSize: 2 };
    const ship = new PlayerShip(state, setup);
    state.add(ship);
    ship.startEncounter();

    const helm = ship.helmState;
    const run = (duration: number) => {
        for (let t = 0; t < duration; t += 100) {
            state.tick(100);
        }
    };
    /** Plays the Slow & Steady to a point straight ahead, and says whether it was played. */
    const flyAhead = (distance: number) => {
        const card = helm.hand.find(candidate => candidate.type === 'slowAndSteady')!;
        const x = ship.getPosition(state.currentTime).x + distance;
        return helm.playCard(card.id, card.type, 'location', `${x},0`) !== null;
    };
    /** Plays a Zig-zag, a Momentum card, to a point straight ahead, and says whether it was played. */
    const weaveAhead = (distance: number) => {
        const card = new CardState(ship.getCardId(), 'zigZag');
        helm.addCardToHand(card);
        const x = ship.getPosition(state.currentTime).x + distance;
        return helm.playCard(card.id, card.type, 'location', `${x},0`) !== null;
    };
    const runUntilManeuverEnds = () => {
        while (helm.activeManeuver) {
            state.tick(100);
        }
    };
    const momentum = () => helm.getEffects().find(effect => effect.type === 'momentum')?.level ?? 0;

    return { state, ship, helm, run, flyAhead, weaveAhead, runUntilManeuverEnds, momentum };
}

describe('Helm power', () => {
    it('makes a maneuver 10% faster, at moving and turning, for each level above its cost', () => {
        expect(helmSpeedPerSparePower).toBe(10);
        const durations = new Map<number, number>();
        for (const power of [1, 2, 3, 5]) {
            const { helm, flyAhead } = createShip();
            helm.adjustPowerLevel(power - helm.powerLevel);
            expect(helm.getManeuverSpeedMultiplier(1)).toBeCloseTo(1 + (power - 1) / 10);
            expect(helm.getManeuverTurnMultiplier(1)).toBeCloseTo(1 + (power - 1) / 10);

            // Slow & Steady (costing 1) comes round onto the point behind as it goes, so this times both turning and moving.
            expect(flyAhead(-6)).toBe(true);
            durations.set(power, helm.activeManeuver!.endTime - helm.activeManeuver!.startTime);
        }

        const noneToSpare = durations.get(1)!;
        expect(durations.get(2)).toBeCloseTo(noneToSpare / 1.1, -1);
        expect(durations.get(3)).toBeCloseTo(noneToSpare / 1.2, -1);
        expect(durations.get(5)).toBeCloseTo(noneToSpare / 1.4, -1);
    });

    it('gives nothing for power that a card needs', () => {
        const { helm } = createShip();
        helm.adjustPowerLevel(2 - helm.powerLevel);

        expect(helm.getManeuverSpeedMultiplier(2)).toBe(1);
        expect(helm.getManeuverSpeedMultiplier(3)).toBe(1);
        expect(helm.getManeuverTurnMultiplier(3)).toBe(1);
    });
});

describe('Momentum', () => {
    it('is gained by starting a Momentum card within 2s of the last maneuver finishing, whatever that was', () => {
        const { helm, run, flyAhead, weaveAhead, runUntilManeuverEnds, momentum } = createShip();
        expect(momentumWindow).toBe(2000);

        expect(flyAhead(3)).toBe(true);
        expect(momentum()).toBe(0);
        runUntilManeuverEnds();

        run(1500);
        expect(weaveAhead(6)).toBe(true);
        expect(momentum()).toBe(1);

        runUntilManeuverEnds();
        expect(weaveAhead(6)).toBe(true);
        expect(momentum()).toBe(2);
        expect(helm.getEffects().find(effect => effect.type === 'momentum')!.progress).toBeNull();
    });

    it('is not gained by following on with a card that is not a Momentum card', () => {
        const { flyAhead, weaveAhead, runUntilManeuverEnds, momentum } = createShip();

        // Slow & Steady neither builds nor spends Momentum.
        weaveAhead(6);
        runUntilManeuverEnds();
        expect(flyAhead(3)).toBe(true);
        expect(momentum()).toBe(0);
    });

    it('is not gained by a maneuver that starts later than that', () => {
        const { run, flyAhead, runUntilManeuverEnds, momentum } = createShip();

        flyAhead(3);
        runUntilManeuverEnds();

        run(2500);
        expect(flyAhead(3)).toBe(true);
        expect(momentum()).toBe(0);
    });

    it('is not gained by following a maneuver that was cut short, or one too short to count', () => {
        const { state, ship, helm, run, flyAhead, runUntilManeuverEnds, momentum } = createShip();

        // Replacing a maneuver that's still being flown.
        flyAhead(10);
        run(2000);
        const strafe = helm.hand.find(card => card.type === 'strafe')!;
        const position = ship.getPosition(state.currentTime);
        expect(helm.playCard(strafe.id, 'strafe', 'location', `${position.x},2`)).not.toBeNull();
        expect(momentum()).toBe(0);

        // Following one that was replaced, and then one that was cancelled.
        expect(flyAhead(10)).toBe(true);
        expect(momentum()).toBe(0);
        run(2000);
        helm.cancelActiveManeuver();
        state.tick(100);
        expect(helm.activeManeuver).toBeNull();
        expect(flyAhead(3)).toBe(true);
        expect(momentum()).toBe(0);

        // Following a hop that took less than a second: a short Strafe.
        runUntilManeuverEnds();
        run(3000);
        const hop = helm.hand.find(card => card.type === 'strafe')!;
        const at = ship.getPosition(state.currentTime);
        expect(helm.playCard(hop.id, 'strafe', 'location', `${at.x + 0.3},${at.y}`)).not.toBeNull();
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBeLessThan(1000);
        runUntilManeuverEnds();
        expect(flyAhead(3)).toBe(true);
        expect(momentum()).toBe(0);
    });

    it('opens a follow-on window for 2s when a maneuver is flown to its end, and closes it once it has been used or has run out', () => {
        const { state, helm, run, flyAhead, runUntilManeuverEnds } = createShip();
        expect(helm.followOn).toBeNull();

        flyAhead(3);
        expect(helm.followOn).toBeNull();
        runUntilManeuverEnds();
        expect(helm.followOn).not.toBeNull();
        expect(helm.followOn!.endTime - helm.followOn!.startTime).toBe(momentumWindow);
        expect(helm.followOn!.startTime).toBe(state.currentTime);

        // Starting the next maneuver in time uses it up.
        run(500);
        expect(helm.followOn).not.toBeNull();
        expect(flyAhead(3)).toBe(true);
        expect(helm.followOn).toBeNull();

        // Leaving it too late lets it close.
        runUntilManeuverEnds();
        run(1500);
        expect(helm.followOn).not.toBeNull();
        run(1000);
        expect(helm.followOn).toBeNull();
    });

    it('opens no follow-on window after a maneuver that was replaced, cancelled, or too short to count', () => {
        const { state, ship, helm, run, flyAhead, runUntilManeuverEnds } = createShip();

        flyAhead(10);
        run(2000);
        const strafe = helm.hand.find(card => card.type === 'strafe')!;
        const position = ship.getPosition(state.currentTime);
        expect(helm.playCard(strafe.id, 'strafe', 'location', `${position.x},2`)).not.toBeNull();
        expect(helm.followOn).toBeNull();

        run(2000);
        helm.cancelActiveManeuver();
        state.tick(100);
        expect(helm.activeManeuver).toBeNull();
        expect(helm.followOn).toBeNull();

        // A hop that took less than a second, after a Slow & Steady that was flown to its end and let the window close.
        expect(flyAhead(3)).toBe(true);
        runUntilManeuverEnds();
        run(3000);
        const hop = helm.hand.find(card => card.type === 'strafe')!;
        const at = ship.getPosition(state.currentTime);
        expect(helm.playCard(hop.id, 'strafe', 'location', `${at.x + 0.3},${at.y}`)).not.toBeNull();
        runUntilManeuverEnds();
        expect(helm.followOn).toBeNull();
    });

    it('syncs the evasion that hit rolls use: the maneuver flown, plus Momentum, and nothing but Momentum without one', () => {
        const { state, helm, runUntilManeuverEnds } = createShip();
        state.tick(100);
        expect(helm.currentEvasion).toBe(0);

        // Slow & Steady has none of its own.
        helm.adjustEffectLevel('momentum', 2);
        state.tick(100);
        expect(helm.currentEvasion).toBe(helm.evasion);
        expect(helm.currentEvasion).toBe(6);

        // A Strafe has 15.
        const strafe = helm.hand.find(card => card.type === 'strafe')!;
        expect(helm.playCard(strafe.id, 'strafe', 'location', '1,2')).not.toBeNull();
        state.tick(100);
        expect(helm.currentEvasion).toBe(helm.evasion);
        expect(helm.currentEvasion).toBe(21);

        // Once it ends, it's all but gone.
        runUntilManeuverEnds();
        helm.adjustEffectLevel('momentum', -2);
        state.tick(100);
        expect(helm.currentEvasion).toBe(0);
    });

    it('is capped at its highest level', () => {
        const { helm, flyAhead, momentum } = createShip();

        flyAhead(10);
        helm.adjustEffectLevel('momentum', 20);
        expect(momentum()).toBe(5);
    });

    it('is lost a level at a time, every 3s that the ship sits still, but not while it keeps flying, however long the flight', () => {
        const { run, helm, flyAhead, runUntilManeuverEnds, momentum } = createShip();
        expect(momentumDecayInterval).toBe(3000);
        // Slow & Steady costs 1: with no power to spare, nothing but Momentum speeds it up.
        helm.adjustPowerLevel(1 - helm.powerLevel);

        flyAhead(6);
        helm.adjustEffectLevel('momentum', 3);
        run(7500);
        expect(helm.activeManeuver).not.toBeNull();
        expect(momentum()).toBe(3);

        runUntilManeuverEnds();
        run(2900);
        expect(momentum()).toBe(3);

        run(200);
        expect(momentum()).toBe(2);
        run(2800);
        expect(momentum()).toBe(2);

        run(300);
        expect(momentum()).toBe(1);
        run(3000);
        expect(momentum()).toBe(0);
    });

    it('loses nothing in the 2s that the next maneuver has to start within, to follow on', () => {
        const { run, helm, flyAhead, weaveAhead, runUntilManeuverEnds, momentum } = createShip();
        expect(momentumDecayInterval).toBeGreaterThan(momentumWindow);

        flyAhead(3);
        helm.adjustEffectLevel('momentum', 2);
        runUntilManeuverEnds();
        run(1900);
        expect(momentum()).toBe(2);

        // Starting a Momentum card adds a level.
        expect(weaveAhead(6)).toBe(true);
        expect(momentum()).toBe(3);
    });

    it('makes the ship 3 points harder to hit for each level, on top of its maneuver', () => {
        const { helm, flyAhead, momentum } = createShip();

        flyAhead(10);
        expect(helm.evasion).toBe(helm.activeManeuver!.card.getParameter('evasion'));
        const base = helm.evasion;

        helm.adjustEffectLevel('momentum', 4);
        expect(momentum()).toBe(4);
        expect(helm.evasionModifier).toBe(12);
        expect(helm.evasion).toBe(base + 12);

        helm.adjustEffectLevel('momentum', -1);
        expect(helm.evasion).toBe(base + 9);

        helm.removeEffect('momentum', 'early');
        expect(helm.evasionModifier).toBe(0);
        expect(helm.evasion).toBe(base);
    });

    it('is shown to the helm as its level, and when the next one will be lost', () => {
        const { state, run, helm, flyAhead, runUntilManeuverEnds } = createShip();

        expect(helm.momentumLevel).toBe(0);
        expect(helm.momentumFade).toBeNull();

        flyAhead(6);
        helm.adjustEffectLevel('momentum', 2);
        expect(helm.momentumLevel).toBe(2);

        // While it's moving, nothing is about to be lost.
        run(1000);
        expect(helm.momentumFade).toBeNull();

        // Once it stops, the time left is counted from when it did.
        runUntilManeuverEnds();
        const stoppedAt = state.currentTime;
        run(300);
        expect(helm.momentumFade).not.toBeNull();
        expect(helm.momentumFade!.endTime - helm.momentumFade!.startTime).toBe(3000);
        expect(helm.momentumFade!.startTime).toBeLessThanOrEqual(stoppedAt);
        expect(helm.momentumFade!.endTime).toBeGreaterThan(state.currentTime);

        // A level goes, and the clock starts again for the next. Losing the last clears it.
        run(2900);
        expect(helm.momentumLevel).toBe(1);
        expect(helm.momentumFade!.endTime).toBeGreaterThan(state.currentTime);
        run(3100);
        expect(helm.momentumLevel).toBe(0);
        expect(helm.momentumFade).toBeNull();
    });

    it('is shown to the helm as a level lost to a hit', () => {
        const { ship, helm, flyAhead } = createShip();

        flyAhead(10);
        helm.adjustEffectLevel('momentum', 2);
        ship.damage({ amount: 1, traits: [], targetSystem: 'hull' });
        expect(helm.momentumLevel).toBe(1);
    });

    it('loses one level each time the ship is hit', () => {
        const { ship, helm, flyAhead, momentum } = createShip();

        flyAhead(10);
        helm.adjustEffectLevel('momentum', 2);

        ship.damage({ amount: 1, traits: [], targetSystem: 'hull' });
        expect(momentum()).toBe(1);

        ship.damage({ amount: 1, traits: [], targetSystem: 'hull' });
        expect(momentum()).toBe(0);

        // With none left, a hit changes nothing.
        ship.damage({ amount: 1, traits: [], targetSystem: 'hull' });
        expect(momentum()).toBe(0);
    });

    it('draws no card for a level lost by sitting still, or to a hit', () => {
        const { ship, helm, run, flyAhead, runUntilManeuverEnds, momentum } = createShip();

        flyAhead(3);
        helm.adjustEffectLevel('momentum', 2);
        runUntilManeuverEnds();

        // Make sure there are cards that could be drawn, and stop the reactor having the helm draw any, as it does now and then.
        helm.deck.push(new CardState(ship.getCardId(), 'strafe'), new CardState(ship.getCardId(), 'strafe'));
        helm.scheduledDraw.addInterceptor('test', () => true);
        run(2900);
        expect(momentum()).toBe(2);
        const handBefore = helm.hand.length;

        run(200);
        expect(momentum()).toBe(1);
        expect(helm.hand).toHaveLength(handBefore);

        ship.damage({ amount: 1, traits: [], targetSystem: 'hull' });
        expect(momentum()).toBe(0);
        expect(helm.hand).toHaveLength(handBefore);
    });

    it('makes each maneuver 10% faster per level', () => {
        const { helm, flyAhead, runUntilManeuverEnds } = createShip();
        helm.adjustPowerLevel(1 - helm.powerLevel);

        // Slow & Steady flies at 0.68 units a second, once it's got up to speed: from slow, over 2 seconds, which loses it most of a second.
        flyAhead(6);
        const unhurried = helm.activeManeuver!.endTime - helm.activeManeuver!.startTime;
        expect(unhurried).toBeGreaterThan(9300);
        expect(unhurried).toBeLessThan(9900);
        helm.adjustEffectLevel('momentum', 2);
        expect(helm.maneuverSpeedMultiplier).toBeCloseTo(1.2);
        runUntilManeuverEnds();

        // Following straight on with Slow & Steady gains no level, as it isn't a Momentum card, but it's flown faster for the two there are.
        flyAhead(6);
        expect(helm.activeManeuver!.endTime - helm.activeManeuver!.startTime).toBeCloseTo(unhurried / 1.2);
        expect(helm.maneuverSpeedMultiplier).toBeCloseTo(1.2);

        helm.removeEffect('momentum', 'expired');
        expect(helm.maneuverSpeedMultiplier).toBe(1);
    });

    it('adds to the speed that helm power to spare gives, but only at moving, not at turning', () => {
        const { helm } = createShip();
        helm.adjustPowerLevel(4 - helm.powerLevel);
        helm.adjustEffectLevel('momentum', 2);

        expect(helm.getManeuverSpeedMultiplier(1)).toBeCloseTo(1 + 0.3 + 0.2);
        expect(helm.getManeuverTurnMultiplier(1)).toBeCloseTo(1.3);
    });

    it('is cleared away after an encounter', () => {
        const { helm, flyAhead, momentum } = createShip();

        flyAhead(6);
        helm.adjustEffectLevel('momentum', 2);
        helm.cleanupAfterEncounter();

        expect(momentum()).toBe(0);
        expect(helm.maneuverSpeedMultiplier).toBe(1);
    });
});

describe('HelmState maneuvers', () => {
    it('puts the card of a maneuver that another one replaces back in the deck', () => {
        const { helm, flyAhead } = createShip();
        const strafe = helm.hand.find(card => card.type === 'strafe')!;

        expect(helm.playCard(strafe.id, 'strafe', 'location', '0,2')).not.toBeNull();
        expect(helm.activeManeuver!.card).toBe(strafe);
        expect(helm.deck.includes(strafe)).toBe(false);

        expect(flyAhead(5)).toBe(true);
        expect(helm.activeManeuver!.card.type).toBe('slowAndSteady');
        expect(helm.deck.filter(card => card === strafe)).toHaveLength(1);
    });

    it('tells whoever asked when the maneuver being flown ends, once, however it ends', () => {
        const { state, helm, flyAhead, runUntilManeuverEnds } = createShip();
        let ended = 0;

        flyAhead(3);
        helm.whenActiveManeuverEnds(() => ended++);
        runUntilManeuverEnds();
        expect(ended).toBe(1);

        flyAhead(10);
        helm.whenActiveManeuverEnds(() => ended++);
        helm.cancelActiveManeuver();
        state.tick(100);
        expect(ended).toBe(2);

        state.tick(100);
        expect(ended).toBe(2);
    });

    it('adds whatever else is making the ship hard to hit to the evasion of the maneuver it is flying', () => {
        const { ship, helm } = createShip();
        const zigZag = new CardState(ship.getCardId(), 'zigZag');
        helm.addCardToHand(zigZag);
        helm.adjustPowerLevel(5);

        expect(helm.evasion).toBe(0);
        helm.evasionModifier = 10;
        expect(helm.evasion).toBe(10);

        expect(helm.playCard(zigZag.id, 'zigZag', 'location', '10,0')).not.toBeNull();
        expect(helm.evasion).toBe(35);
    });
});
