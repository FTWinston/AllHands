import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { keepRunSaved } from 'src/savedRun/keepRunSaved';
import { seededRandom, settleRewards, setupGameRoom, startCampaign } from 'src/testUtils';
import { getHostileShips } from 'src/utils/shipQueries';
import { describe, expect, it, vi } from 'vitest';
import type { Campaign } from './Campaign';
import type { GameState } from 'src/state/GameState';
import type { PlayerShip } from 'src/state/PlayerShip';

const rooms = setupGameRoom();

/** A run that opens with a skirmish, as one with a tutorial will open with that. */
function startWithSkirmish(shipCount = 1) {
    const state = rooms.createState(seededRandom(11));
    const { campaign, ships } = startCampaign(state, shipCount, undefined, 'skirmish');
    return { state, campaign, ships, ship: ships[0] };
}

function win(state: GameState) {
    for (const hostile of getHostileShips(state)) {
        hostile.destroy();
    }
    expect(state.encounterOutcome).toBe('success');
}

const getDecks = (ship: PlayerShip) => shipSystems.map((system) => {
    const { hand, deck } = ship.getSystem(system);
    return [...hand, ...deck].map(card => ({ type: card.type, isDamaged: card.isDamaged, stabilised: card.hasTrait('stabilised') })).sort((a, b) => a.type.localeCompare(b.type));
});

/** Goes from the first sector's intro to its map, where salvage would be offered. */
function goToMap(campaign: Campaign, ship: PlayerShip) {
    expect(campaign.dismissMessage()).toBe(true);
    expect(campaign.state.encounterKind).toBe('outfitting');
    settleRewards(campaign);
    expect(campaign.warpAway(ship)).toBe(true);
    expect(campaign.state.phase).toBe('map');
}

describe('a run that opens with an encounter', () => {
    it('starts in it, before there is any sector, map or message', () => {
        const { state, campaign, ship } = startWithSkirmish();

        expect(state).toMatchObject({ phase: 'encounter', encounterId: 'skirmish', map: null, message: null });
        expect(campaign.sectorNumber).toBe(0);
        expect(campaign.isInEncounter).toBe(true);
        expect(ship.helmState.hand.length).toBeGreaterThan(0);
        expect(campaign.selectRoute(ship, 'anywhere')).toBe(false);
        expect(campaign.dismissMessage()).toBe(false);
    });

    it('goes on to the first sector once every ship has left, as if they\'d just started', () => {
        const { state, campaign, ships } = startWithSkirmish(2);
        const [ship, other] = ships;
        const decksBefore = getDecks(ship);
        const antimatter = ship.antimatter;

        ship.helmState.adjustHealth(-3);
        ship.hullState.adjustHealth(-4);
        win(state);
        expect(ship.helmState.hand.some(card => card.type === 'warpAway')).toBe(true);

        expect(campaign.warpAway(ship)).toBe(true);
        expect(state.phase).toBe('encounter');
        expect(campaign.warpAway(other)).toBe(true);

        expect(state).toMatchObject({ phase: 'sectorIntro', encounter: null, message: { kind: 'intro' }, map: { sectorNumber: 1 } });
        expect(campaign.sectorNumber).toBe(1);
        expect(ship.antimatter).toBe(antimatter);
        expect(getDecks(ship)).toEqual(decksBefore);
        expect(shipSystems.every(system => ship.getSystem(system).health === ship.getSystem(system).maxHealth)).toBe(true);
    });

    it('gives no salvage for it, even once they reach the map', () => {
        const { state, campaign, ship } = startWithSkirmish();
        win(state);
        campaign.warpAway(ship);

        goToMap(campaign, ship);

        expect(ship.salvage).toHaveLength(0);
        expect(ship.hasUnsettledRewards).toBe(false);
    });

    it('is lost if the ship is, without anything to say about a sector', () => {
        const { state, ship } = startWithSkirmish();

        ship.destroy();

        expect(state).toMatchObject({ gameStatus: 'ended', outcome: 'defeat', message: null, encounter: null });
    });

    it('leaves an earlier run\'s save alone if it\'s lost before the first sector', () => {
        const save = vi.fn();
        const clear = vi.fn();
        const { state, campaign, ship } = startWithSkirmish();
        keepRunSaved(campaign, { save, clear });

        ship.destroy();

        expect(state.outcome).toBe('defeat');
        expect(save).not.toHaveBeenCalled();
        expect(clear).not.toHaveBeenCalled();
    });

    it('is saved from the first sector on, and its save cleared once it\'s over', () => {
        const save = vi.fn();
        const clear = vi.fn();
        const { state, campaign, ship } = startWithSkirmish();
        keepRunSaved(campaign, { save, clear });

        win(state);
        campaign.warpAway(ship);
        expect(save).not.toHaveBeenCalled();

        goToMap(campaign, ship);
        expect(save).toHaveBeenCalledWith(expect.objectContaining({ sectorNumber: 1, next: 'map' }));

        campaign.selectRoute(ship, state.map!.availableNodeIds[0]);
        ship.destroy();
        expect(state.outcome).toBe('defeat');
        expect(clear).toHaveBeenCalledTimes(1);
    });
});
