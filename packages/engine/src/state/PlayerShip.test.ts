import { UntargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { PlayerShipSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import { shipSetup, setupGameRoom, startCampaign } from 'src/testUtils';
import { describe, it, expect, vi } from 'vitest';
import { CardState } from './CardState';
import { CrewState } from './CrewState';
import { PlayerShip } from './PlayerShip';

const rooms = setupGameRoom();

const cards: UntargetedCardType[] = ['patternAlpha', 'patternAlpha', 'patternAlpha', 'patternAlpha'];
const baseSetup = shipSetup(undefined);
const setup: PlayerShipSetupInfo = {
    ...baseSetup,
    hull: { ...baseSetup.hull, cards: [...cards, ...cards] },
    tactical: { ...baseSetup.tactical, cards },
    // Science and engineer hold cards that helm and tactical already do, so they add no seen card types of their own.
    science: { ...baseSetup.science, cards: ['slowAndSteady'] },
    engineer: { ...baseSetup.engineer, cards: ['laserCannon'] },
};

function createShipWithCrew() {
    const gameState = rooms.createState();
    const ship = new PlayerShip(gameState, setup);
    gameState.add(ship);

    const sendShipHit = vi.fn();
    ship.crew = { sendShipHit } as unknown as CrewState;

    return { ship, sendShipHit };
}

describe('PlayerShip hits', () => {
    it('tells the crew how much damage got through the shields', () => {
        const { ship, sendShipHit } = createShipWithCrew();

        ship.damage({ amount: 3, traits: [], targetSystem: 'tactical' });

        expect(sendShipHit).toHaveBeenCalledExactlyOnceWith({ damage: 3, system: 'tactical' });
    });

    it('tells the crew which system an unaimed hit landed on', () => {
        const { ship, sendShipHit } = createShipWithCrew();

        ship.damage({ amount: 1, traits: [] });

        expect(sendShipHit).toHaveBeenCalledExactlyOnceWith({ damage: 1, system: expect.toBeOneOf(shipSystems) });
    });

    it('syncs the damage taken as system health', () => {
        const { ship } = createShipWithCrew();

        ship.damage({ amount: 3, traits: [], targetSystem: 'tactical' });

        // 60% of 3, rounded up, goes to the targeted system, and the rest to the hull.
        expect(ship.tacticalState.health).toBe(ship.tacticalState.maxHealth - 2);
        expect(ship.hullState.health).toBe(ship.hullState.maxHealth - 1);
    });
});

describe('PlayerShip system summaries', () => {
    it('start with every system\'s power and health, the reactor included', () => {
        const { ship } = createShipWithCrew();

        for (const system of shipSystems) {
            const { powerLevel, health, maxHealth } = ship.getSystem(system);
            expect(ship.systemSummaries[system]).toEqual(expect.objectContaining({ powerLevel, health, maxHealth }));
        }
        expect(ship.systemSummaries.hull.maxHealth).toBe(8);
    });

    it('follow changes in power', () => {
        const { ship } = createShipWithCrew();
        const powerLevel = ship.helmState.powerLevel;

        ship.helmState.adjustPowerLevel(1);
        ship.reactorState.adjustPowerLevel(2);

        expect(ship.systemSummaries.helm.powerLevel).toBe(powerLevel + 1);
        expect(ship.systemSummaries.reactor.powerLevel).toBe(ship.reactorState.powerLevel);
    });

    it('follow damage and repairs', () => {
        const { ship } = createShipWithCrew();

        ship.damage({ amount: 3, traits: [], targetSystem: 'tactical' });

        expect(ship.systemSummaries.tactical.health).toBe(ship.tacticalState.maxHealth - 2);
        expect(ship.systemSummaries.hull.health).toBe(ship.hullState.maxHealth - 1);

        ship.fullyRepair();

        expect(ship.systemSummaries.tactical.health).toBe(ship.tacticalState.maxHealth);
    });

    it('follow cards joining or leaving a deck, which changes max health', () => {
        const { ship } = createShipWithCrew();
        const maxHealth = ship.engineerState.maxHealth;

        const card = new CardState(ship.getCardId(), 'purge');
        ship.engineerState.addDeckCard(card);

        expect(ship.systemSummaries.engineer).toEqual(expect.objectContaining({ health: maxHealth + 1, maxHealth: maxHealth + 1 }));

        ship.engineerState.removeDeckCard(card.id);

        expect(ship.systemSummaries.engineer.maxHealth).toBe(maxHealth);
    });
});

describe('PlayerShip card plays', () => {
    function createShipInCampaign() {
        const state = rooms.createState();
        const { campaign, ships: [ship] } = startCampaign(state);

        const sendCardPlayed = vi.fn();
        ship.crew = { sendCardPlayed } as unknown as CrewState;

        return { campaign, ship, sendCardPlayed };
    }

    it('tell the crew which crew system played a card, during an encounter', () => {
        const { campaign, ship, sendCardPlayed } = createShipInCampaign();
        campaign.devLoadEncounter('skirmish');

        ship.crewPlayedCard('science');

        expect(sendCardPlayed).toHaveBeenCalledExactlyOnceWith({ system: 'science' });
    });

    it('never count for the reactor or hull', () => {
        const { campaign, ship, sendCardPlayed } = createShipInCampaign();
        campaign.devLoadEncounter('skirmish');

        ship.crewPlayedCard('reactor');
        ship.crewPlayedCard('hull');

        expect(sendCardPlayed).not.toHaveBeenCalled();
    });

    it('aren\'t told outside an encounter, or at a station', () => {
        const { campaign, ship, sendCardPlayed } = createShipInCampaign();

        // The campaign starts in the sector intro.
        ship.crewPlayedCard('helm');

        campaign.devLoadEncounter('repairStation');
        ship.crewPlayedCard('helm');

        expect(sendCardPlayed).not.toHaveBeenCalled();
    });
});

describe('PlayerShip antimatter', () => {
    it('starts with none, and can be added to', () => {
        const { ship } = createShipWithCrew();
        expect(ship.antimatter).toBe(0);

        ship.addAntimatter(10);
        ship.addAntimatter(30);
        ship.addAntimatter(-5);

        expect(ship.antimatter).toBe(40);
    });

    it('only spends antimatter the ship has', () => {
        const { ship } = createShipWithCrew();
        ship.addAntimatter(30);

        expect(ship.trySpendAntimatter(20)).toBe(true);
        expect(ship.antimatter).toBe(10);

        expect(ship.trySpendAntimatter(20)).toBe(false);
        expect(ship.trySpendAntimatter(-5)).toBe(false);
        expect(ship.antimatter).toBe(10);

        expect(ship.trySpendAntimatter(10)).toBe(true);
        expect(ship.antimatter).toBe(0);
    });
});

describe('PlayerShip seen card types', () => {
    function createShipWithDecks() {
        const gameState = rooms.createState();
        const ship = new PlayerShip(gameState, {
            ...setup,
            helm: { ...setup.helm, cards: ['slowAndSteady', 'slowAndSteady', 'slowAndSteady'] },
            tactical: { ...setup.tactical, cards: ['laserCannon'] },
        });
        gameState.add(ship);
        return ship;
    }

    it('counts every starting deck card as seen, once each', () => {
        const ship = createShipWithDecks();

        expect([...ship.seenCardTypes]).toEqual(['slowAndSteady', 'laserCannon']);
    });

    it('counts known card types from earlier games as seen first, ignoring any already in a deck', () => {
        const gameState = rooms.createState();
        const ship = new PlayerShip(gameState, {
            ...setup,
            helm: { ...setup.helm, cards: ['slowAndSteady'] },
            tactical: { ...setup.tactical, cards: ['laserCannon'] },
        }, ['purge', 'slowAndSteady']);

        expect([...ship.seenCardTypes]).toEqual(['purge', 'slowAndSteady', 'laserCannon']);
    });

    it('ignores expendable, campaign and encounter-only cards', () => {
        const ship = createShipWithDecks();

        ship.markCardTypesSeen(['warpAway', 'deflectorPhasedAntiprotonBeam', 'reactorPowerHelm', 'flare', 'efficiency', 'efficiency']);

        expect([...ship.seenCardTypes]).toEqual(['slowAndSteady', 'laserCannon', 'efficiency']);
    });

    it('sees cards added to a hand', () => {
        const ship = createShipWithDecks();

        ship.helmState.addCard('zigZag');

        expect(ship.seenCardTypes).toContain('zigZag');
    });

    it('sees cards added to a deck', () => {
        const ship = createShipWithDecks();

        ship.engineerState.addDeckCard(new CardState(ship.getCardId(), 'purge'));

        expect(ship.seenCardTypes).toContain('purge');
    });

    it('sees every card offered in a shop', () => {
        const ship = createShipWithDecks();

        ship.tacticalState.stockShop([
            new CardState(ship.getCardId(), 'laserArray'),
            new CardState(ship.getCardId(), 'fusionTorpedo'),
        ]);

        expect(ship.seenCardTypes).toContain('laserArray');
        expect(ship.seenCardTypes).toContain('fusionTorpedo');
    });
});
