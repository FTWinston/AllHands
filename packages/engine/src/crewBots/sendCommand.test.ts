import { ClockTimer } from '@colyseus/timer';
import { Campaign } from 'src/campaign/Campaign';
import { playerFactionId } from 'src/campaign/factions';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { IdPool } from 'src/classes/IdPool';
import { GameState } from 'src/state/GameState';
import { PlayerShip } from 'src/state/PlayerShip';
import { seededRandom } from 'src/testUtils';
import { beforeEach, describe, expect, it } from 'vitest';
import { sendCommand } from './sendCommand';

let state: GameState;
let campaign: Campaign;
let ship: PlayerShip;

beforeEach(() => {
    state = new GameState(new IdPool(), new ClockTimer(false), 1, seededRandom(1));
    state.initFactions([{ id: playerFactionId }], playerFactionId);
    ship = new PlayerShip(state, playerShipSetup);
    state.add(ship);
    campaign = new Campaign(state);
});

// Bots are held to what a player's phone could send.
describe('a bot\'s commands', () => {
    it('can only be its own station\'s', () => {
        ship.engineerState.repairCapacity = 1;

        expect(() => sendCommand(state, campaign, ship, 'helm', 'repair', { system: 'helm' })).toThrow('repair');
        expect(sendCommand(state, campaign, ship, 'engineer', 'repair', { system: 'helm' })).toBe(true);
    });

    it('have to be real commands, with the right message', () => {
        expect(() => sendCommand(state, campaign, ship, 'helm', 'winTheGame', {})).toThrow('winTheGame');
        expect(() => sendCommand(state, campaign, ship, 'engineer', 'repair', { system: 'kitchen' })).toThrow('kitchen');
    });

    it('can be turned down by the game', () => {
        ship.engineerState.repairCapacity = 0;

        expect(sendCommand(state, campaign, ship, 'engineer', 'repair', { system: 'helm' })).toBe(false);
        expect(sendCommand(state, campaign, ship, 'helm', 'playCard', { cardId: -1, cardType: 'zigZag', targetType: 'no-target', targetId: '' })).toBe(false);
    });
});
