import { defineEngineCards } from 'engine/content/EngineContent';
import { cards as sharedCards } from './reactorCards.shared';

export const cards = defineEngineCards(sharedCards, {
    reactorPowerHull: {
        play: (_world, ship) => {
            ship.hullState.scheduledDraw.invoke();
            return true;
        },
        damaged: (_world, ship) => {
            ship.hullState.adjustEffectLevel('reducedPower', 1);
        },
        repaired: (_world, ship) => {
            ship.hullState.adjustEffectLevel('reducedPower', -1);
        },
    },
    reactorPowerReactor: {
        play: (_world, ship) => {
            ship.reactorState.scheduledDraw.invoke();
            return true;
        },
        damaged: (_world, ship) => {
            ship.reactorState.adjustEffectLevel('reducedPower', 1);
        },
        repaired: (_world, ship) => {
            ship.reactorState.adjustEffectLevel('reducedPower', -1);
        },
    },
    reactorPowerHelm: {
        play: (_world, ship) => {
            ship.helmState.scheduledDraw.invoke();
            return true;
        },
        damaged: (_world, ship) => {
            ship.helmState.adjustEffectLevel('reducedPower', 1);
        },
        repaired: (_world, ship) => {
            ship.helmState.adjustEffectLevel('reducedPower', -1);
        },
    },
    reactorPowerScience: {
        play: (_world, ship) => {
            ship.scienceState.scheduledDraw.invoke();
            return true;
        },
        damaged: (_world, ship) => {
            ship.scienceState.adjustEffectLevel('reducedPower', 1);
        },
        repaired: (_world, ship) => {
            ship.scienceState.adjustEffectLevel('reducedPower', -1);
        },
    },
    reactorPowerTactical: {
        play: (_world, ship) => {
            ship.tacticalState.scheduledDraw.invoke();
            return true;
        },
        damaged: (_world, ship) => {
            ship.tacticalState.adjustEffectLevel('reducedPower', 1);
        },
        repaired: (_world, ship) => {
            ship.tacticalState.adjustEffectLevel('reducedPower', -1);
        },
    },
    reactorPowerEngineer: {
        play: (_world, ship) => {
            ship.engineerState.scheduledDraw.invoke();
            return true;
        },
        damaged: (_world, ship) => {
            ship.engineerState.adjustEffectLevel('reducedPower', 1);
        },
        repaired: (_world, ship) => {
            ship.engineerState.adjustEffectLevel('reducedPower', -1);
        },
    },
});
