import { place, positionOf, runCrew, startEncounter, type Behaviour } from 'engine/encounterTestUtils';
import { setupGameRoom } from 'engine/testUtils';
import { getHostileShips } from 'engine/utils/shipQueries';
import { describe, expect, it } from 'vitest';
import { marrowScenarioId, type SlowBoatEncounter } from './SlowBoatEncounter.engine';
import type { AiShip } from 'engine/state/AiShip';

const rooms = setupGameRoom();

/** A campaign running Slow Boat, with the clinic ship and the harriers picked out. */
function createSlowBoat(seed = 3) {
    const { state, ship } = startEncounter<SlowBoatEncounter>(rooms, 'slowBoat', { seed });
    const marrow = state.getObjectByScenarioId(marrowScenarioId) as AiShip;

    return {
        state,
        ship,
        marrow,
        harriers: getHostileShips(state),
        /** What has been said so far. */
        hails: [] as string[],
    };
}

type Crew = ReturnType<typeof createSlowBoat>;

/** Plays the encounter out, noting everything that's said. */
function runCrossing(crew: Crew, ...behaviours: Behaviour<Crew>[]) {
    const { state, hails } = crew;

    return runCrew(crew, 400_000, behaviours, () => {
        if (state.hail && state.hail.text !== hails[hails.length - 1]) {
            hails.push(state.hail.text);
        }
    });
}

/** How Slow Boat plays out with the real AI, which says whether it's tuned right, rather than whether it works. */
describe('SlowBoatEncounter balance', () => {
    it('the clinic ship flies its whole route, warning of each turn before it makes it, and is thanked at the end', () => {
        const crew = createSlowBoat();
        const { marrow, harriers, hails } = crew;
        const heardAtWaypoint: string[][] = [];

        // Its shields are kept up, so this is only about the flying.
        const { outcome, seconds } = runCrossing(crew, () => {
            marrow.hullState.restoreShields();

            const reached = marrow.ai.commander.waypointsReached;
            if (reached > heardAtWaypoint.length) {
                heardAtWaypoint.push([...hails]);
            }
        });

        expect(outcome).toBe('success');
        expect(heardAtWaypoint[0]).toContain('Coming about to port in five.');
        expect(heardAtWaypoint[0]).not.toContain('Coming about to starboard in five.');
        expect(heardAtWaypoint[1]).toContain('Coming about to starboard in five.');
        expect(hails[hails.length - 1]).toContain('Jump point');

        // Long enough to make a plan and change it, short enough for a sector to fit in half an hour.
        expect(seconds).toBeGreaterThan(150);
        expect(seconds).toBeLessThan(260);

        expect(harriers.every(harrier => harrier.ai.commander.isWithdrawing)).toBe(true);
    });

    it.each([9, 10])('a crew that does nothing loses the clinic ship before it gets there (seed %i)', (seed) => {
        const crew = createSlowBoat(seed);

        const { outcome } = runCrossing(crew);

        expect(outcome).toBe('failure');
        // It says its shields are going before it's lost. Not always the last of it, though: the end can come faster than that takes to say.
        expect(crew.hails.some(line => line.startsWith('Shields'))).toBe(true);
    });

    it.each([9, 10])('a crew that stays close with its shields extended gets it there, at the cost of its own shields (seed %i)', (seed) => {
        const crew = createSlowBoat(seed);
        const { state, ship, marrow } = crew;
        const ownShield = ship.hullState.shield;

        const { outcome } = runCrossing(crew, () => {
            // Helm keeps alongside, and the engineer keeps the shields out.
            const { x, y, angle } = positionOf(state, marrow);
            place(state, ship, { x, y: y - 2 }, angle);

            if (!ship.hasExtendedShields) {
                ship.hullState.addEffect('shieldsExtended');
            }
        });

        expect(outcome).toBe('success');
        // Most of them, as that's all the crew did: nobody fired a shot.
        expect(ship.hullState.shield).toBeLessThan(ownShield / 2);
    });
});
