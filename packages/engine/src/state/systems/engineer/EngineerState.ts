import { ArraySchema, type } from '@colyseus/schema';
import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { SystemSetupInfo, EngineerSystemInfo } from 'common-data/features/space/types/GameObjectInfo';
import { EngineCardDefinition, EngineSystemTargetCardDefinition } from 'src/cards/EngineCardDefinition';
import { getSystemsDueToDraw } from 'src/cards/reactorFeed';
import { getSystemEffectDefinition } from 'src/effects/getEngineSystemEffectDefinition';
import { CrewSystemState } from '../CrewSystemState';
import { EngineerSystemTile } from './EngineerSystemTile';
import { HullSystemTile } from './HullSystemTile';
import type { Ship } from 'src/state/Ship';
import type { World } from 'src/state/World';

export class EngineerState extends CrewSystemState implements EngineerSystemInfo {
    constructor(setup: SystemSetupInfo, world: World, ship: Ship, scannedSystemIndex: number, initialPowerLevel: number, getCardId: () => number) {
        super(setup, 'engineer', world, ship, scannedSystemIndex, initialPowerLevel, getCardId);
    }

    public initSystems() {
        const ship = this.getShip();
        this.systems.push(new HullSystemTile(ship.hullState));
        this.systems.push(new EngineerSystemTile(ship.reactorState, 'reactor'));
        this.systems.push(new EngineerSystemTile(ship.helmState, 'helm'));
        this.systems.push(new EngineerSystemTile(ship.scienceState, 'science'));
        this.systems.push(new EngineerSystemTile(ship.tacticalState, 'tactical'));
        this.systems.push(new EngineerSystemTile(ship.engineerState, 'engineer'));
    }

    @type([EngineerSystemTile]) systems = new ArraySchema<EngineerSystemTile>();

    /** The tile of one of the ship's systems, wherever that is in the grid. */
    getTile(system: 'hull'): HullSystemTile;
    getTile(system: ShipSystem): EngineerSystemTile;
    getTile(system: ShipSystem): EngineerSystemTile {
        const tile = this.systems.find(candidate => candidate.system === system);
        if (!tile) {
            throw new Error(`Ship ${this.getShip().id} has no ${system} tile`);
        }
        return tile;
    }

    /** Sized against systems' max health (8 for a crew station, 12 for the hull, 18 for the reactor), so a full meter is a lot of repair, but not all of it. */
    @type('uint8') maxRepairCapacity = 12;

    /** How much capacity a card played onto the "repair" target adds, for each point of power it costs. One that costs nothing can't be spent this way. */
    static readonly repairCapacityPerCost = 1;

    /**
     * How much to repair when repairing a system. Consumed when repairing, and recharged by playing cards onto the "repair" (fake) system target.
     */
    @type('uint8') repairCapacity: number = this.maxRepairCapacity;

    override resetCardGeneration() {
        super.resetCardGeneration();

        for (const tile of this.systems) {
            tile.generating = false;
        }
    }

    override updateCardGeneration() {
        super.updateCardGeneration();

        const topCard = this.getShip().reactorState.deck[0];
        const nextSystems = topCard ? getSystemsDueToDraw(topCard) : [];
        for (const tile of this.systems) {
            tile.generating = nextSystems.includes(tile.system);
        }
    }

    update(currentTime: number) {
        // Ticks come first, as an effect's last one is due just as it runs out.
        this.processEffectTicks(currentTime);
        this.removeExpiredEffects(currentTime);
    }

    /** Update each tile's copies of its system's cards, which only the engineer of a player ship can see. */
    mirrorSystemCards() {
        for (const tile of this.systems) {
            tile.mirrorSystemCards();
        }
    }

    /**
     * Remove any effects from system tiles whose duration has reached its end time.
     */
    private removeExpiredEffects(currentTime: number) {
        for (const tile of this.systems) {
            // Removing one effect can add or remove others on the same tile (e.g. Emergency Power leaves Flux, which can damage a card), so find them all first.
            const expired = tile.effects.filter(effect => effect.progress && currentTime >= effect.progress.endTime);

            for (let i = expired.length - 1; i >= 0; i--) {
                const effect = expired[i];
                if (tile.effects.includes(effect)) {
                    tile.removeEffect(effect.type, 'expired');
                }
            }
        }
    }

    /**
     * Run tick functions for effects that have a tick interval, once for each interval that has passed since they last ran, up to when the effect runs out.
     * Each is counted from when the last was due, not from when it ran, so an effect ticks as many times however long the game's own ticks are.
     */
    private processEffectTicks(currentTime: number) {
        for (const tile of this.systems) {
            // A tick can add or remove effects on the same tile (e.g. a tractor beam can break), so find them all first.
            for (const effect of tile.effects.filter(({ type }) => getSystemEffectDefinition(type).tickInterval)) {
                const { tick, tickInterval } = getSystemEffectDefinition(effect.type);
                const until = Math.min(currentTime, effect.progress?.endTime ?? currentTime);

                while (tick && tickInterval && effect.lastTickTime + tickInterval <= until && tile.effects.includes(effect)) {
                    effect.lastTickTime += tickInterval;
                    tick(tile, effect.level);
                }
            }
        }
    }

    /**
     * Get the systems adjacent to the system at the given index.
     * The grid is 3 rows × 2 columns (indices 0-5):
     *   0 | 1
     *   2 | 3
     *   4 | 5
     * Adjacent means sharing an edge (horizontal or vertical, not diagonal).
     */
    public getAdjacentSystems(systemIndex: number): EngineerSystemTile[] {
        const indices: number[] = [];
        // Horizontal neighbor (same row, other column)
        indices.push(systemIndex % 2 === 0 ? systemIndex + 1 : systemIndex - 1);
        // Above
        if (systemIndex >= 2) indices.push(systemIndex - 2);
        // Below
        if (systemIndex < 4) indices.push(systemIndex + 2);
        return indices.map(i => this.systems[i]);
    }

    /**
     * Play a card from the hand by moving it to the end of the deck.
     * Ensures that all requirements are met before playing.
     * Returns the card if found and played, null otherwise.
     */
    override playCard(cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string): EngineCardDefinition | null {
        if (targetType === 'system' && targetId === 'repair') {
            const found = this.findCardForCapacity(cardId);
            if (!found || found.cost <= 0) {
                return null;
            }

            this.repairCapacity = Math.min(this.repairCapacity + found.cost * EngineerState.repairCapacityPerCost, this.maxRepairCapacity);

            this.handlePlayedCard(found.card, found.cardIndex, false);

            return found.definition;
        } else {
            return super.playCard(cardId, cardType, targetType, targetId);
        }
    }

    override playSystemCard(cardDefinition: EngineSystemTargetCardDefinition, targetId: string, parameters: CardParameters): boolean {
        // A card that chooses one of the system's cards names it after the system. It's found by its id, as the system may have drawn since it was chosen.
        const [systemId, chosenCardId] = cardDefinition.choosesCard ? targetId.split(':') : [targetId];
        const systemTile = this.systems.find(s => s.system === systemId);
        const chosenCard = systemTile && [...systemTile.systemState.hand, ...systemTile.systemState.deck].find(card => String(card.id) === chosenCardId);

        if (!systemTile || (cardDefinition.choosesCard && !chosenCard)
            || !cardDefinition.play(this.getWorld(), this.getShip(), systemTile, parameters, chosenCard)) {
            console.log('card refused to play');
            return false;
        }

        return true;
    }

    /* Repair the specified system, consuming repair capacity. */
    repair(system: ShipSystem) {
        const systemState = this.getShip().getSystem(system);
        if (!systemState) {
            console.warn(`System ${system} not found on ship ${this.getShip().id}`);
            return;
        }

        const repairAmount = Math.min(systemState.maxHealth - systemState.health, this.repairCapacity);
        if (repairAmount > 0) {
            systemState.adjustHealth(repairAmount);
            this.repairCapacity -= repairAmount;
        }
    }
}
