import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { setupGameRoom } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import { CardCooldownState } from '../CardCooldownState';
import { CardState } from '../CardState';
import { PlayerShip } from '../PlayerShip';

const rooms = setupGameRoom();

function createShip() {
    const state = rooms.createState();
    const ship = new PlayerShip(state, playerShipSetup);
    state.add(ship);
    ship.startEncounter();

    const tile = (system: string) => ship.engineerState.systems.find(candidate => candidate.system === system)!;
    return { state, ship, tile };
}

describe('SystemState power', () => {
    it('goes back to what the reactor gives it once the encounter is over, whatever effects were still on it', () => {
        const { ship, tile } = createShip();

        tile('helm').addEffect('auxPower');
        tile('tactical').addEffect('divertAllPowerGain', 3);
        tile('science').addEffect('reducedPower', 2);
        expect(ship.helmState.powerLevel).toBe(4);
        expect(ship.tacticalState.powerLevel).toBe(5);
        expect(ship.scienceState.powerLevel).toBe(1);

        ship.cleanupAfterEncounter();

        expect(ship.helmState.powerLevel).toBe(3);
        expect(ship.tacticalState.powerLevel).toBe(3);
        expect(ship.scienceState.powerLevel).toBe(3);
        expect(tile('helm').power).toBe(3);
    });

    it('goes back to what the reactor gives it when it was pushed below nothing, and when it was pushed above the most', () => {
        const { ship, tile } = createShip();

        tile('helm').addEffect('reducedPower', 5);
        tile('tactical').addEffect('divertAllPowerGain', 5);
        expect(ship.helmState.powerLevel).toBe(0);
        expect(ship.tacticalState.powerLevel).toBe(5);

        ship.cleanupAfterEncounter();

        expect(ship.helmState.powerLevel).toBe(3);
        expect(ship.tacticalState.powerLevel).toBe(3);
    });

    it('comes back for each of its reactor cards once the encounter ends, whether they were damaged or critically damaged', () => {
        const { ship } = createShip();
        const helmCards = [...ship.reactorState.deck].filter(card => card.type === 'reactorPowerHelm');
        const critical = helmCards[0];
        critical.addTrait('stabilised', ExtraTraitType.Normal);
        // Damage the stabilised one and the rest: it's critically damaged, and the others can be repaired.
        ship.reactorState.adjustHealth(-ship.reactorState.health);
        expect(critical.hasTrait('critical')).toBe(true);
        expect(ship.helmState.powerLevel).toBe(0);

        ship.cleanupAfterEncounter();

        expect(critical.hasTrait('critical')).toBe(false);
        expect(critical.hasTrait('stabilised')).toBe(true);
        expect(ship.helmState.powerLevel).toBe(3);
        expect(ship.hullState.powerLevel).toBe(3);
        expect(ship.engineerState.systems.find(tile => tile.system === 'helm')!.hasEffect('reducedPower')).toBe(false);
    });

    it('goes back to what the reactor gives it after a full repair, which clears every effect', () => {
        const { ship, tile } = createShip();

        tile('engineer').addEffect('auxPower');
        ship.fullyRepair();

        expect(ship.engineerState.powerLevel).toBe(3);
    });

    it('takes each effect off through its own handler, so the power it ends with follows whatever the reactor now gives, not what it gave at the start', () => {
        const { ship, tile } = createShip();

        // As if the reactor were changed to give helm another level.
        ship.helmState.adjustPowerLevel(1);
        tile('helm').addEffect('auxPower');
        expect(ship.helmState.powerLevel).toBe(5);

        ship.cleanupAfterEncounter();

        expect(ship.helmState.powerLevel).toBe(4);
    });

    it('doesn\'t move a reduction in power to another system as it clears it', () => {
        const { ship, tile } = createShip();

        tile('science').addEffect('reducedPower', 2);
        ship.cleanupAfterEncounter();

        expect(ship.engineerState.systems.some(candidate => candidate.hasEffect('reducedPower'))).toBe(false);
        for (const system of shipSystems.map(name => ship.getSystem(name))) {
            expect(system.powerLevel).toBe(3);
        }
    });

    it('undoes an effect on the cost of a system\'s cards before the cards are put back', () => {
        const { ship } = createShip();
        const costs = () => [...ship.scienceState.deck, ...ship.scienceState.hand].sort((a, b) => a.id - b.id).map(card => card.getParameter('cost'));
        const before = costs();

        ship.scienceState.addEffect('reducedCardCost');
        ship.cleanupAfterEncounter();

        expect(costs()).toEqual(before);
    });

    it('brings a card that arrives while its system\'s cards cost less down with them, so it\'s back to its own cost once that ends', () => {
        const { ship } = createShip();
        const science = ship.scienceState;

        science.adjustCostOfEveryCard(-1);
        const arrived = new CardState(ship.getCardId(), 'passiveScan');
        science.addCardToHand(arrived);
        expect(arrived.getParameter('cost')).toBe(0);

        science.adjustCostOfEveryCard(1);
        expect(arrived.getParameter('cost')).toBe(1);
    });

    it('doesn\'t bring a card that moves within its system down a second time', () => {
        const { ship } = createShip();
        const science = ship.scienceState;
        const card = science.deck[0];
        const cost = card.getParameter('cost');

        science.adjustCostOfEveryCard(-1);
        science.drawFromTop(1);
        expect(card.getParameter('cost')).toBe(cost - 1);

        science.adjustCostOfEveryCard(1);
        expect(card.getParameter('cost')).toBe(cost);
    });

    it('changes the cost of cards in slots along with the rest, so they\'re back to their own cost when they come out', () => {
        const { ship } = createShip();
        const maneuver = new CardState(ship.getCardId(), 'zigZag');
        ship.helmState.setActiveManeuver(new CardCooldownState(maneuver, 0, 1000, 1));
        const weapon = new CardState(ship.getCardId(), 'laserCannon');
        ship.tacticalState.slots[0].insertCard(weapon, 0);
        const scan = new CardState(ship.getCardId(), 'passiveScan');
        ship.scienceState.modifierSlotCard = scan;

        for (const [system, card] of [[ship.helmState, maneuver], [ship.tacticalState, weapon], [ship.scienceState, scan]] as const) {
            const cost = card.getParameter('cost');

            system.adjustCostOfEveryCard(-1);
            expect(card.getParameter('cost')).toBe(cost - 1);

            system.adjustCostOfEveryCard(1);
            expect(card.getParameter('cost')).toBe(cost);
        }
    });

    it('never brings a card\'s cost below nothing, however far it\'s reduced', () => {
        const { ship } = createShip();
        const card = new CardState(ship.getCardId(), 'passiveScan');
        ship.scienceState.addCardToHand(card);

        ship.scienceState.adjustCostOfEveryCard(-3);

        expect(card.getParameter('cost')).toBe(0);
        expect(card.getParameters().cost).toBe(0);
    });

    it('gives the power back from a reset that\'s under way', () => {
        const { ship, tile } = createShip();

        tile('tactical').addEffect('resetting');
        expect(ship.tacticalState.powerLevel).toBe(0);
        ship.cleanupAfterEncounter();

        expect(ship.tacticalState.powerLevel).toBe(3);
    });

    it('doesn\'t set off a reactor breach that\'s counting down as the encounter ends', () => {
        const { state, ship } = createShip();

        ship.reactorState.adjustHealth(-ship.reactorState.health);
        expect(ship.reactorState.hasEffect('reactorBreach')).toBe(true);
        ship.cleanupAfterEncounter();

        expect(state.objects.has(ship.id)).toBe(true);
    });
});
