import { ArraySchema, Schema, type } from '@colyseus/schema';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { LeveledSystemEffectType, SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { EngineerSystemTileInfo } from 'common-data/features/space/types/GameObjectInfo';
import { InterceptableAction } from 'src/classes/InterceptableAction';
import { getSystemEffectDefinition } from 'src/effects/getEngineSystemEffectDefinition';
import { CardState } from 'src/state/CardState';
import { CooldownState } from 'src/state/CooldownState';
import { SystemState } from '../SystemState';
import { mirrorCards } from './mirrorCards';
import { SystemEffect } from './SystemEffect';
import type { EffectRemoval } from 'src/effects/EngineSystemEffectDefinition';

export class EngineerSystemTile extends Schema implements EngineerSystemTileInfo {
    constructor(readonly systemState: SystemState, system: ShipSystem) {
        super();
        this.system = system;
        this.side = systemState.side;
        this.power = systemState.powerLevel;
        this.setHealthFromSystem(systemState);
        systemState.linkEngineerSystem(this);
        this.mirrorSystemCards();
    }

    @type('string') system: ShipSystem;
    @type('string') readonly side: SystemSide | null;
    @type('number') readonly power: number;
    // All set from the system by setHealthFromSystem.
    @type('number') readonly health: number = 0;
    @type('number') readonly maxHealth: number = 0;
    @type('number') readonly stabilised: number = 0;
    @type('number') readonly damaged: number = 0;
    @type('number') readonly critical: number = 0;
    @type([SystemEffect]) effects = new ArraySchema<SystemEffect>();

    // Copies of the system's own cards, so the engineer can see every system's cards. Kept up to date by mirrorSystemCards.
    // (The system's arrays can't simply be shared: cards first added under another crew member's state aren't then encoded for the engineer's view.)
    @type([CardState]) readonly hand = new ArraySchema<CardState>();
    @type([CardState]) readonly deck = new ArraySchema<CardState>();

    /** Update the copies of the system's hand and deck to match the system itself. */
    mirrorSystemCards() {
        mirrorCards(this.systemState.hand, this.hand);
        mirrorCards(this.systemState.deck, this.deck);
    }

    /** Whether the next card the reactor draws will make this system draw one. */
    @type('boolean') generating = false;

    /** Emitted when health, power or effects change. */
    readonly scienceScanDataChanged = new InterceptableAction();

    /** Integer percentage adjustment to shield pass-through damage for this system. Adjusted by shieldFocus/shieldReduced effects. */
    shieldPassThroughModifier: number = 100;

    setHealthFromSystem(systemState: SystemState) {
        const breakdown = systemState.getDamageBreakdown();
        const self = this as { health: number; maxHealth: number; stabilised: number; damaged: number; critical: number };
        self.health = systemState.health;
        self.maxHealth = systemState.maxHealth;
        self.stabilised = breakdown.stabilised;
        self.damaged = breakdown.damaged;
        self.critical = breakdown.critical;
        this.scienceScanDataChanged.invoke();
    }

    setPowerLevelFromSystem(systemState: SystemState) {
        (this as { power: number }).power = systemState.powerLevel;
        this.scienceScanDataChanged.invoke();
    }

    adjustSystemHealth(value: number) {
        this.systemState.adjustHealth(value);
    }

    adjustSystemPowerLevel(value: number) {
        this.systemState.adjustPowerLevel(value);
    }

    /** Whether this system is one that can have the given effect. */
    canHaveEffect(effectType: SystemEffectType): boolean {
        return getSystemEffectDefinition(effectType).systems?.includes(this.system) ?? true;
    }

    /**
     * Add an effect to this system, or reset its duration if already present.
     * It lasts for the duration given, in ms, or the effect's own if none is.
     * Returns false if this system can't have it.
     */
    addEffect(effectType: SystemEffectType, level: number = 1, duration?: number): boolean {
        if (!this.canHaveEffect(effectType)) {
            return false;
        }

        const startTime = this.systemState.getWorld().currentTime;

        const definition = getSystemEffectDefinition(effectType);

        const lastsFor = duration ?? definition.duration;
        const cooldown = lastsFor ? new CooldownState(startTime, startTime + lastsFor) : null;

        let effect = this.effects.find(e => e.type === effectType);
        if (effect) {
            effect.progress = cooldown;
        } else {
            effect = new SystemEffect(effectType, cooldown, level);

            if (definition.tickInterval) {
                effect.lastTickTime = startTime;
            }

            if (!definition.apply(this, level)) {
                return false;
            }

            this.effects.push(effect);
        }

        this.scienceScanDataChanged.invoke();
        return true;
    }

    /**
     * Remove a specific effect from this system.
     * Returns true if the effect was found and removed.
     */
    removeEffect(effectType: SystemEffectType, removal: EffectRemoval): boolean {
        const index = this.effects.findIndex(e => e.type === effectType);
        if (index === -1) {
            return false;
        }
        const level = this.effects[index].level;
        this.effects.splice(index, 1);

        getSystemEffectDefinition(effectType)
            .remove(this, removal, level);

        this.scienceScanDataChanged.invoke();
        return true;
    }

    /** Remove every effect from this system early, as a reset does, other than any that can't be removed. Each does what it would if removed early, so this isn't for clearing them away: see `clearEffects`. */
    removeAllEffects() {
        // Removing one end of a power transfer removes the other, which looks for the first in turn. So each has to be gone before it's undone, or it would be undone twice.
        const removable = this.effects.map(effect => effect.type).filter(type => !getSystemEffectDefinition(type).unremovable);
        for (const type of removable) {
            this.removeEffect(type, 'early');
        }
    }

    /**
     * Clear every effect away, as at the end of an encounter or on a full repair. Each undoes whatever it did, such as raising or lowering the power,
     * but doesn't do what it would if removed early, such as moving to another system: there's nowhere for it to go, as they're all being cleared.
     */
    clearEffects() {
        while (this.effects.length > 0) {
            const [effect] = this.effects.splice(0, 1);
            getSystemEffectDefinition(effect.type).remove(this, 'cleared', effect.level);
        }

        this.scienceScanDataChanged.invoke();
    }

    /**
     * Check if this system has a specific effect.
     */
    hasEffect(effectType: SystemEffectType): boolean {
        return this.effects.some(e => e.type === effectType);
    }

    /**
     * Get the current level of an effect on this system, or 0 if the effect is not present.
     */
    getEffectLevel(effectType: LeveledSystemEffectType): number {
        const effect = this.effects.find(e => e.type === effectType);
        return effect ? effect.level : 0;
    }

    /**
     * Change the level of a leveled effect on this system by a specified adjustment, up to the effect's declared max level.
     * Adds the effect at the adjustment's level if positive, and it is not already present.
     * Returns true if no more levels can be added after the increment.
     */
    adjustEffectLevel(effectType: LeveledSystemEffectType, adjustment: number) {
        if (!adjustment) {
            return false;
        }

        const def = getSystemEffectDefinition(effectType);
        const maxLevel = def.maxLevel ?? 255;

        const effect = this.effects.find(e => e.type === effectType);
        if (effect) {
            const oldLevel = effect.level;
            if (adjustment > 0 && oldLevel >= maxLevel) {
                return true;
            }
            const newLevel = Math.min(oldLevel + adjustment, maxLevel);
            if (newLevel > 0) {
                effect.level = newLevel;
                def.onLevelChanged?.(this, newLevel, oldLevel);
                this.scienceScanDataChanged.invoke();
                return newLevel >= maxLevel;
            } else {
                this.removeEffect(effectType, 'early');
                return false;
            }
        } else if (adjustment > 0) {
            const level = Math.min(adjustment, maxLevel);
            this.addEffect(effectType, level);
            return level >= maxLevel;
        } else {
            return false;
        }
    }
}
