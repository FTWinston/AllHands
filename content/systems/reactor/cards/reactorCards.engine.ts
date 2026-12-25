import { getReactorCardTypeForSystem } from 'common-data/features/cards/utils/getReactorCardTypeForSystem';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { NoTargetCardFunctionality } from 'engine/cards/EngineCardDefinition';
import { getSystemsFedBy } from 'engine/cards/reactorFeed';
import { defineEngineCards } from 'engine/content/EngineContent';
import { cards as sharedCards } from './reactorCards.shared';
import type { Ship } from 'engine/state/Ship';
import type { EngineerSystemTile } from 'engine/state/systems/engineer/EngineerSystemTile';

/**
 * The system that gets a level of power back when the given system's reactor card is repaired: that system, if it has lost any.
 * If not, a card such as Reset or Shunt has moved the loss, so it's whichever has the most that its own damaged cards don't account for.
 */
function findSystemToRestore(ship: Ship, system: ShipSystem): EngineerSystemTile | undefined {
    const ownTile = ship.engineerState.getTile(system);
    if (ownTile.hasEffect('reducedPower')) {
        return ownTile;
    }

    const damagedCards = [...ship.reactorState.hand, ...ship.reactorState.deck].filter(card => card.isDamaged);
    const getLossFromElsewhere = (tile: EngineerSystemTile) => tile.getEffectLevel('reducedPower')
        - damagedCards.filter(card => card.type === getReactorCardTypeForSystem(tile.system)).length;

    return ship.engineerState.systems
        .filter(tile => tile.hasEffect('reducedPower'))
        .sort((a, b) => getLossFromElsewhere(b) - getLossFromElsewhere(a))[0];
}

/** A reactor card gives its own system a level of power for as long as it's undamaged, and has a system draw each time it's played: its own, unless it has been rerouted or split. */
function createReactorCard(system: ShipSystem): NoTargetCardFunctionality {
    return {
        play: (_world, ship, _parameters, card) => {
            for (const fedSystem of getSystemsFedBy(card)) {
                ship.getSystem(fedSystem).scheduledDraw.invoke();
            }
            return true;
        },
        damaged: (_world, ship) => {
            ship.getSystem(system).adjustEffectLevel('reducedPower', 1);
        },
        repaired: (_world, ship) => {
            const tile = findSystemToRestore(ship, system);
            if (!tile) {
                return;
            }

            if (tile.getEffectLevel('reducedPower') > 1) {
                tile.adjustEffectLevel('reducedPower', -1);
            } else {
                // Lowering it to nothing would count as removing it early, which passes it on to another system (as Reset does). A repair ends it.
                tile.removeEffect('reducedPower', 'expired');
            }
        },
    };
}

export const cards = defineEngineCards(sharedCards, {
    reactorPowerHull: createReactorCard('hull'),
    reactorPowerReactor: createReactorCard('reactor'),
    reactorPowerHelm: createReactorCard('helm'),
    reactorPowerScience: createReactorCard('science'),
    reactorPowerTactical: createReactorCard('tactical'),
    reactorPowerEngineer: createReactorCard('engineer'),
});
