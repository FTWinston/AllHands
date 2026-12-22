import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { NoTargetCardFunctionality } from 'engine/cards/EngineCardDefinition';
import { getSystemsFedBy } from 'engine/cards/reactorFeed';
import { defineEngineCards } from 'engine/content/EngineContent';
import { cards as sharedCards } from './reactorCards.shared';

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
            const tile = ship.engineerState.systems.find(candidate => candidate.system === system);
            if (tile && tile.getEffectLevel('reducedPower') > 1) {
                tile.adjustEffectLevel('reducedPower', -1);
            } else {
                // Lowering it to nothing would count as removing it early, which passes it on to another system (as Purge does). A repair ends it.
                tile?.removeEffect('reducedPower', 'expired');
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
