import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { joltingAccuracyLoss } from 'common-data/features/cards/utils/weaponTraitStats';
import { defineEngineEffects } from 'engine/content/EngineContent';
import { effects as sharedEffects } from './weaponTraitsEffects.shared';
import type { CardState } from 'engine/state/CardState';
import type { EngineerSystemTile } from 'engine/state/systems/engineer/EngineerSystemTile';

export const effects = defineEngineEffects(sharedEffects, {
    irradiated: {
        apply: () => true,
        remove: () => { },
        // Damages the system by the effect's level each time it ticks, as any other damage to it would.
        tick: (system, level) => {
            system.systemState.applyDamage.invoke(level);
        },
    },
    drained: {
        apply: (system, level) => {
            system.adjustSystemPowerLevel(-level);
            return true;
        },
        remove: (system, _removal, level) => {
            system.adjustSystemPowerLevel(level);
        },
        onLevelChanged: (system, newLevel, oldLevel) => {
            system.adjustSystemPowerLevel(oldLevel - newLevel);
        },
    },
    hacked: {
        // Every card in the hand, and every card added to it while this lasts, is unplayable until it ends.
        apply: (system) => {
            const disabled = new Set<CardState>();
            disabledCards.set(system, disabled);

            const disable = (card: CardState) => {
                if (!card.hasTrait('unplayable')) {
                    card.addTrait('unplayable', ExtraTraitType.Negative);
                    disabled.add(card);
                }
            };

            for (const card of system.systemState.hand) {
                disable(card);
            }

            system.systemState.cardAddedToHand.addListener('hacked', disable);
            return true;
        },
        // Wherever the cards it made unplayable have gone, they can be played again.
        remove: (system) => {
            system.systemState.cardAddedToHand.removeListener('hacked');

            for (const card of disabledCards.get(system) ?? []) {
                card.removeTrait('unplayable');
            }

            disabledCards.delete(system);
        },
    },
    jolted: {
        // It goes on the tactical system, as it's that system's weapons it puts off their aim.
        apply: (system) => {
            system.systemState.getShip().helmState.weaponAccuracyModifier -= joltingAccuracyLoss;
            return true;
        },
        remove: (system) => {
            system.systemState.getShip().helmState.weaponAccuracyModifier += joltingAccuracyLoss;
        },
    },
    disruptGeneration: {
        apply: (system) => {
            // Stop scheduled draw events while this effect is active.
            // The level of this effect should be reduced by 1 each time a scheduled draw would have fired.
            system.systemState.scheduledDraw.addInterceptor('disruptGeneration', () => {
                system.adjustEffectLevel('disruptGeneration', -1);
                return true;
            });
            return true;
        },
        remove: (system) => {
            // When removed, allow scheduled draw events to fire again.
            system.systemState.scheduledDraw.removeInterceptor('disruptGeneration');
        },
    },
});

/** The cards that each disabled system's System Disabled effect made unplayable. */
const disabledCards = new WeakMap<EngineerSystemTile, Set<CardState>>();
