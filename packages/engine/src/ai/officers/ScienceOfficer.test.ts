import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { AiShip } from 'src/state/AiShip';
import { shipSetup, setupGameRoom, TestRandom } from 'src/testUtils';
import { describe, it, expect, vi } from 'vitest';
import { createBlackboard, resolveAiConfig } from '../types';
import { ScienceOfficer } from './ScienceOfficer';

const rooms = setupGameRoom();

function createWorld() {
    const state = rooms.createState(new TestRandom());
    state.initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');
    const setup = { ...shipSetup('raiders'), goal: { type: 'search-and-destroy' as const }, skill: 1 };
    setup.science = { ...setup.science, cards: ['passiveScan', 'passiveScan', 'passiveScan'] as never, initialHandSize: 3 };
    const ship = new AiShip(state, setup);
    state.add(ship);
    const enemy = new AiShip(state, { ...shipSetup('player', 5, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
    state.add(enemy);
    ship.updateKnownObjects(0);

    const officer = new ScienceOfficer(ship, state, resolveAiConfig(setup as never));
    const bb = createBlackboard(setup.goal);
    bb.targetId = enemy.id;
    return { ship, enemy, officer, bb };
}

describe('ScienceOfficer', () => {
    it('scans an unidentified slot of the blackboard target', () => {
        const { ship, enemy, officer, bb } = createWorld();
        const playSpy = vi.spyOn(ship.scienceState, 'playCard');
        officer.think(bb, 0);
        expect(playSpy).toHaveBeenCalledWith(expect.any(Number), 'passiveScan', 'enemy', `target/${enemy.id}/0`);
    });

    it('moves on to the next unidentified slot after a scan lands', () => {
        const { ship, enemy, officer, bb } = createWorld();
        officer.think(bb, 0); // identifies slot 0
        const playSpy = vi.spyOn(ship.scienceState, 'playCard');
        officer.think(bb, 1000);
        expect(playSpy).toHaveBeenCalledWith(expect.any(Number), 'passiveScan', 'enemy', `target/${enemy.id}/1`);
    });

    it('carries on scanning unidentified slots while reading a hand, and never reads one itself', () => {
        const { ship, enemy, officer, bb } = createWorld();
        officer.think(bb, 0); // identifies slot 0
        const scanned = enemy.helmState.scannedSystemIndex === 0 ? 'helm'
            : enemy.scienceState.scannedSystemIndex === 0 ? 'science'
                : enemy.tacticalState.scannedSystemIndex === 0 ? 'tactical'
                    : 'engineer';
        const card = ship.scienceState.hand[0];
        expect(ship.scienceState.playCard(card.id, card.type, 'scan', `hand/${enemy.id}/${scanned}`)).not.toBeNull();

        const playSpy = vi.spyOn(ship.scienceState, 'playCard');
        officer.think(bb, 1000);

        expect(playSpy).toHaveBeenCalledWith(expect.any(Number), 'passiveScan', 'enemy', `target/${enemy.id}/1`);
        expect(playSpy).not.toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.stringMatching(/^hand\//));
    });

    it('plays any scan card it holds, with whatever that card does when it reveals a system', () => {
        const { ship, enemy, officer, bb } = createWorld();
        const science = ship.scienceState;
        science.discard(science.hand.length);
        science.addCard('antiprotonScan');
        Object.assign(science, { powerLevel: 5 });

        officer.think(bb, 0);

        expect(science.hand.some(card => card.type === 'antiprotonScan')).toBe(false);
        expect(science.systemOrderByTarget.get(enemy.id)?.order.some(system => system !== 0)).toBe(true);
        expect([...enemy.engineerState.systems].some(tile => tile.hasEffect('antiprotonResidue'))).toBe(true);
    });

    it('does not waste scans without a target', () => {
        const { ship, officer, bb } = createWorld();
        bb.targetId = null;
        const playSpy = vi.spyOn(ship.scienceState, 'playCard');
        officer.think(bb, 0);
        expect(playSpy).not.toHaveBeenCalled(); // deflector loads score 4 < threshold
    });
});
