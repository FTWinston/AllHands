import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { runCrew, startEncounter, type Behaviour } from 'engine/encounterTestUtils';
import { setupGameRoom } from 'engine/testUtils';
import { describe, expect, it } from 'vitest';
import { ostlerScenarioId, type FeverShipEncounter } from './FeverShipEncounter.engine';
import type { WeaponTrait } from 'common-data/features/cards/types/CardTrait';
import type { AiShip } from 'engine/state/AiShip';

const rooms = setupGameRoom();

/** A campaign running Fever Ship with the update in the given system. The encounter is loaded again until the random pick comes out that way. */
function createFeverShip(infected: CrewRoleName, { seed = 3, elite = false } = {}) {
    const { state, campaign, ship } = startEncounter<FeverShipEncounter>(rooms, 'feverShip', { seed, elite });

    for (let attempt = 0; attempt < 50; attempt++) {
        const encounter = campaign.activeEncounter as FeverShipEncounter;

        if (encounter.infectedSystem === infected) {
            return { state, encounter, ship, ostler: state.getObjectByScenarioId(ostlerScenarioId) as AiShip };
        }

        campaign.devLoadEncounter('feverShip', elite);
    }

    throw new Error(`Fever Ship never infected ${infected}`);
}

type Crew = ReturnType<typeof createFeverShip>;

const weapons: Record<'array' | 'torpedo', { amount: number; traits: WeaponTrait[] }> = {
    array: { amount: 10, traits: ['energyWeapon'] },
    torpedo: { amount: 40, traits: ['torpedoWeapon'] },
};

/**
 * Tactical lands a shot on each of these systems in turn, one every `intervalMs` from the first, moving on to the next once it's out.
 * Shots always hit: this is about what each hit costs her, not about aiming.
 */
function shootAt(systems: CrewRoleName[], weapon: keyof typeof weapons, intervalMs: number, firstAtMs = 0): Behaviour<Crew> {
    const order = [...systems];

    return ({ ship, ostler }, elapsedMs) => {
        if (elapsedMs < firstAtMs || (elapsedMs - firstAtMs) % intervalMs !== 0 || order.length === 0) {
            return;
        }

        while (order.length > 1 && ostler.getCrewSystem(order[0]).health <= 0) {
            order.shift();
        }

        ostler.damage({ ...weapons[weapon], targetSystem: order[0], sourceId: ship.id });
    };
}

/** What a played-out Fever Ship comes to, which says whether it's tuned right, rather than whether it works. */
describe('FeverShipEncounter balance', () => {
    const idleRuns = (['helm', 'science', 'engineer'] as const).flatMap(infected => [3, 7, 11, 13, 17].map(seed => [infected, seed] as const));
    const idleRunsSeen: { destroyed: boolean; wentForSystems: boolean }[] = [];

    it.each(idleRuns)('a crew that does nothing loses most of its shields to her arrays in four minutes, and sometimes the ship (%s infected, seed %i)', (infected, seed) => {
        const crew = createFeverShip(infected, { seed });
        const { ship, ostler } = crew;
        const startingShield = ship.hullState.shield;
        // Going for its hull, she fires plain shots and never has a system in mind.
        let wentForSystems = false;

        const { outcome } = runCrew(crew, 240_000, [() => {
            wentForSystems ||= ostler.ai.blackboard.focusSystem !== null;
        }]);
        idleRunsSeen.push({ destroyed: outcome === 'crew destroyed', wentForSystems });

        expect([null, 'crew destroyed']).toContain(outcome);
        expect(outcome === 'crew destroyed' ? 0 : ship.hullState.shield).toBeLessThan(startingShield / 2);
    });

    // An idle crew is always destroyed in the end, at anything from 100 to 330 seconds. Which side of four minutes it falls is decided by a coin:
    // whether she goes for its hull or its systems, an even chance each time she takes a target. Going for its hull, 23 runs of 27 were over inside four minutes;
    // going for its systems, 6 of 33 (seeds 1 to 20, three cases each). So how many of these 15 end inside four minutes follows how many times the coin came up hull,
    // and is about half: it's whether each run went the way of its coin that says the encounter is tuned as it should be.
    it('a crew that does nothing is destroyed in some of those runs: those where she goes for its hull rather than its tactical system', () => {
        const forHull = idleRunsSeen.filter(seen => !seen.wentForSystems);
        const forSystems = idleRunsSeen.filter(seen => seen.wentForSystems);
        const destroyed = (runs: typeof idleRunsSeen) => runs.filter(seen => seen.destroyed).length;

        expect(forHull.length).toBeGreaterThan(0);
        expect(forSystems.length).toBeGreaterThan(0);
        expect(destroyed(forHull)).toBeGreaterThan(forHull.length / 2);
        expect(destroyed(forSystems)).toBeLessThan(forSystems.length / 2);
    });

    it('science gets a new scan card every six seconds, on top of the one it starts with', () => {
        const crew = createFeverShip('helm');
        const { state, ship } = crew;
        const drawnAt: number[] = [];
        const start = state.currentTime;
        ship.scienceState.cardAddedToHand.addListener('balance', () => drawnAt.push(state.currentTime - start));

        // Science plays each card as it comes, so the hand never fills.
        runCrew(crew, 60_000, [() => ship.scienceState.discard(ship.scienceState.hand.length)]);

        // So finding the right one of four scan slots (one to four cards), then reading its hand (one more), takes up to half a minute.
        expect(drawnAt.length).toBe(10);
        expect(drawnAt[0]).toBeLessThanOrEqual(6000);
        expect(drawnAt[3]).toBeLessThanOrEqual(24_000);
    });

    it.each([3, 7])('a crew that does nothing against her torpedoes is destroyed inside two minutes (seed %i)', (seed) => {
        const crew = createFeverShip('tactical', { seed });

        const { outcome, seconds } = runCrew(crew, 240_000);

        expect(outcome).toBe('crew destroyed');
        expect(seconds).toBeLessThan(120);
    });

    it.each(crewRoleNames)('a crew that puts an array on the right system every ten seconds stops her inside a minute, with most of her hull left (%s infected)', (infected) => {
        const crew = createFeverShip(infected);

        const { outcome, seconds } = runCrew(crew, 240_000, [shootAt([infected], 'array', 10_000, 10_000)]);

        expect(outcome).toBe('success');
        expect(seconds).toBeLessThan(60);
        expect(crew.ostler.hullState.health).toBeGreaterThanOrEqual(13);
    });

    it.each(crewRoleNames)('a crew that puts out the wrong system first still stops her, with less of her hull to spare (%s infected)', (infected) => {
        const crew = createFeverShip(infected);
        const wrong = crewRoleNames.find(role => role !== infected)!;

        const { outcome } = runCrew(crew, 240_000, [shootAt([wrong, infected], 'array', 10_000, 10_000)]);

        expect(outcome).toBe('success');
        expect(crew.ostler.hullState.health).toBeGreaterThanOrEqual(8);
        expect(crew.ostler.hullState.health).toBeLessThan(13);
    });

    it('a crew that only uses torpedoes can afford two wrong guesses with her shields up, but not a third shot', () => {
        const crew = createFeverShip('engineer');

        const { outcome } = runCrew(crew, 240_000, [shootAt(['helm', 'tactical', 'engineer'], 'torpedo', 10_000, 10_000)]);

        expect(outcome).toBe('failure');
    });

    it('elite: a crew that knows where the update went still stops her, with about half her hull left', () => {
        const crew = createFeverShip('tactical', { elite: true });

        const { outcome } = runCrew(crew, 240_000, [
            (playing, elapsedMs) => shootAt([playing.encounter.infectedSystem], 'array', 10_000, 10_000)(playing, elapsedMs),
        ]);

        expect(outcome).toBe('success');
        expect(crew.ostler.hullState.health).toBeGreaterThanOrEqual(6);
        expect(crew.ostler.hullState.health).toBeLessThan(13);
    });
});
