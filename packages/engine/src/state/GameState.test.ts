import { AiShip } from 'src/state/AiShip';
import { GameState } from 'src/state/GameState';
import { shipSetup, setupGameRoom } from 'src/testUtils';
import { describe, it, expect, vi } from 'vitest';

const rooms = setupGameRoom();

function createGameState() {
    const state = rooms.createState();
    state.initFactions([{ id: 'raiders' }], 'raiders');
    return state;
}

function aiShip(state: GameState, id?: string) {
    return new AiShip(state, { ...shipSetup('raiders'), id, goal: { type: 'search-and-destroy' }, skill: 1 });
}

describe('GameState scenarioId lookup', () => {
    it('resolves an object by its scenario-authored scenarioId', () => {
        const state = createGameState();
        const ship = aiShip(state, 'boss');
        state.add(ship);

        expect(state.getObjectByScenarioId('boss')).toBe(ship);
    });

    it('returns undefined for an unknown scenarioId, and for objects without one', () => {
        const state = createGameState();
        const ship = aiShip(state);
        state.add(ship);

        expect(state.getObjectByScenarioId('boss')).toBeUndefined();
    });

    it('stops resolving a scenarioId once its owning object is removed', () => {
        const state = createGameState();
        const ship = aiShip(state, 'boss');
        state.add(ship);
        state.remove(ship);

        expect(state.getObjectByScenarioId('boss')).toBeUndefined();
    });

    it('keeps resolving to the newer object when a scenarioId is reused, even if the older one is removed first', () => {
        const state = createGameState();
        const first = aiShip(state, 'boss');
        state.add(first);
        const second = aiShip(state, 'boss');
        state.add(second);

        // Removing the stale first owner must not clobber the index entry now owned by `second`.
        state.remove(first);

        expect(state.getObjectByScenarioId('boss')).toBe(second);
    });
});

describe('GameState removing objects', () => {
    it('only removes an object once, so its id is never given to two others', () => {
        const state = createGameState();
        const ship = aiShip(state);
        state.add(ship);
        const removals: string[] = [];
        state.objectRemoved.addListener('test', ({ object, reason }) => removals.push(`${object.id} ${reason}`));

        state.remove(ship, 'departed');
        state.remove(ship);

        expect(removals).toEqual([`${ship.id} departed`]);
        const ids = Array.from({ length: 200 }, () => state.getNewId());
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('leaves an object that has the id of one already removed', () => {
        const state = createGameState();
        const gone = aiShip(state);
        state.add(gone);
        state.remove(gone);

        const next = aiShip(state);
        Object.assign(next, { id: gone.id });
        state.add(next);
        state.remove(gone);

        expect(state.objects.get(gone.id)).toBe(next);
    });
});

describe('GameState setTimeout', () => {
    it('waits for a delay in game time, however fast that is running', () => {
        const state = createGameState();
        const done: string[] = [];
        state.setTimeout(() => done.push('later'), 1000);
        state.setTimeout(() => done.push('sooner'), 500);

        state.tick(400);
        expect(done).toEqual([]);

        // Slowing down partway through slows what's left of the wait.
        state.timeScale = 0.2;
        state.tick(400);
        expect(done).toEqual([]);
        state.tick(100);
        expect(done).toEqual(['sooner']);

        state.timeScale = 2;
        state.tick(250);
        expect(done).toEqual(['sooner', 'later']);
        state.tick(1000);
        expect(done).toEqual(['sooner', 'later']);
    });

    it('can schedule more from what it calls, in the order they were due', () => {
        const state = createGameState();
        const done: string[] = [];
        state.setTimeout(() => done.push('second'), 20);
        state.setTimeout(() => {
            done.push('first');
            state.setTimeout(() => done.push('third'), 10);
        }, 10);

        state.tick(50);
        expect(done).toEqual(['first', 'second']);
        state.tick(10);
        expect(done).toEqual(['first', 'second', 'third']);
    });

    it('still calls the rest of what was due if something it calls throws', () => {
        const state = createGameState();
        const done: string[] = [];
        state.setTimeout(() => done.push('before'), 10);
        state.setTimeout(() => {
            throw new Error('faulty card');
        }, 20);
        state.setTimeout(() => done.push('after'), 30);

        expect(() => state.tick(50)).toThrow('faulty card');
        state.tick(50);
        expect(done).toEqual(['before', 'after']);
    });
});

describe('GameState ticks', () => {
    it('carry on past an object that throws every time, so that it only stops itself', () => {
        const state = createGameState();
        const [faulty, other] = [aiShip(state), aiShip(state)];
        state.add(faulty);
        state.add(other);
        faulty.tick = () => {
            throw new Error('faulty ship');
        };
        const tickOther = vi.spyOn(other, 'tick');
        const ticked = vi.fn();
        state.ticked.addListener('test', ticked);

        expect(() => state.tick(50)).toThrow('faulty ship');
        expect(() => state.tick(50)).toThrow('faulty ship');

        expect(tickOther).toHaveBeenCalledTimes(2);
        expect(ticked).toHaveBeenCalledTimes(2);
    });
});
