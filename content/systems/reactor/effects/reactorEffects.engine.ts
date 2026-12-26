import { defineEngineEffects } from 'engine/content/EngineContent';
import { effects as sharedEffects } from './reactorEffects.shared';

export const effects = defineEngineEffects(sharedEffects, {
    reducedPower: {
        apply: (system, level) => {
            system.adjustSystemPowerLevel(-level);
            return true;
        },
        remove: (system, removal, level) => {
            system.adjustSystemPowerLevel(level);

            if (removal === 'early') {
                // If removed early, add this effect to a different system instead, on top of any it already has.
                const ship = system.systemState.getShip();
                const anotherSystem = ship.random.pick(ship.engineerState.systems.filter(s => s.system !== system.system));
                anotherSystem.adjustEffectLevel('reducedPower', level);
            }
        },
        onLevelChanged: (system, newLevel, oldLevel) => {
            system.adjustSystemPowerLevel(oldLevel - newLevel);
        },
    },
    reactorBreach: {
        apply: () => true,
        remove: (system, removal) => {
            // A breach that's still counting down as the encounter ends doesn't go off.
            if (removal !== 'cleared') {
                system.systemState.getShip().destroy();
            }
        },
    },
});
