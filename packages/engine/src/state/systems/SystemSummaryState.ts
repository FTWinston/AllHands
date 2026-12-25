import { Schema, type } from '@colyseus/schema';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { SystemInfo, SystemSummariesInfo, SystemSummaryInfo } from 'common-data/features/space/types/GameObjectInfo';
import { WeakPointState } from './WeakPointState';
import type { SystemState } from './SystemState';

/** A system's power and health, without its cards. Each system keeps its own up to date (see `SystemState.summary`). */
export class SystemSummaryState extends Schema implements SystemSummaryInfo {
    @type('uint8') powerLevel = 0;
    @type('uint8') health = 0;
    @type('uint8') maxHealth = 0;
    @type('string') side: SystemSide | null = null;
    /** Kept up to date by the ship (see `Ship.updateWeakPoint`). */
    @type(WeakPointState) weakPoint: WeakPointState | null = null;

    /** Copies the system's power and health, if they've changed. */
    update(system: SystemInfo) {
        if (this.powerLevel !== system.powerLevel) {
            this.powerLevel = system.powerLevel;
        }
        if (this.health !== system.health) {
            this.health = system.health;
        }
        if (this.maxHealth !== system.maxHealth) {
            this.maxHealth = system.maxHealth;
        }
    }
}

/** The summaries of all six of a ship's systems, which they keep up to date themselves. */
export class SystemSummariesState extends Schema implements SystemSummariesInfo {
    constructor(systems: Record<keyof SystemSummariesInfo, SystemState>) {
        super();
        this.hull = systems.hull.summary;
        this.reactor = systems.reactor.summary;
        this.helm = systems.helm.summary;
        this.science = systems.science.summary;
        this.tactical = systems.tactical.summary;
        this.engineer = systems.engineer.summary;
    }

    @type(SystemSummaryState) readonly hull: SystemSummaryState;
    @type(SystemSummaryState) readonly reactor: SystemSummaryState;
    @type(SystemSummaryState) readonly helm: SystemSummaryState;
    @type(SystemSummaryState) readonly science: SystemSummaryState;
    @type(SystemSummaryState) readonly tactical: SystemSummaryState;
    @type(SystemSummaryState) readonly engineer: SystemSummaryState;
}
