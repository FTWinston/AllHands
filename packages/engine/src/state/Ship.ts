import { entity, type, view } from '@colyseus/schema';
import { CardType, EnemyTargetedCardType, UntargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { DeflectorWeakness, weaknessDeliveries, weaknessModifiers, weaknessSubstances } from 'common-data/features/cards/utils/deflectorWeakness';
import { ownShipClientRole, ownHelmClientRole, ownScienceClientRole, ownTacticalClientRole, ownEngineerClientRole, CrewRoleName, crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { ShipHit } from 'common-data/features/ships/types/ShipHit';
import { ShipSystem, shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { extendedShieldsRange } from 'common-data/features/ships/utils/extendedShields';
import { Damage } from 'common-data/features/space/types/Damage';
import { ShipInfo, ShipSetupInfo, WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { distanceSq } from 'common-data/features/space/utils/vectors';
import { applyWeaponTrait } from 'src/cards/applyWeaponTrait';
import { ListenableEvent } from 'src/classes/ListenableEvent';
import { getSystemEffectDefinition } from 'src/effects/getEngineSystemEffectDefinition';
import { GameObject } from './GameObject';
import { MobileObject } from './MobileObject';
import { MotionKeyframe } from './MotionKeyframe';
import { EngineerState } from './systems/engineer/EngineerState';
import { HelmState } from './systems/HelmState';
import { HullState } from './systems/HullState';
import { ReactorState } from './systems/ReactorState';
import { ScannedHullState } from './systems/science/ScannedHullState';
import { ScienceState } from './systems/science/ScienceState';
import { SystemState } from './systems/SystemState';
import { TacticalState } from './systems/tactical/TacticalState';
import type { CrewSystemState } from './systems/CrewSystemState';
import type { World } from './World';

@entity
export abstract class Ship extends MobileObject implements ShipInfo {
    constructor(
        world: World,
        setup: ShipSetupInfo
    ) {
        super(
            world,
            setup,
            new MotionKeyframe(world.currentTime, setup.position.x, setup.position.y, setup.position.angle)
        );

        // Randomize the order of systems on the scan interface, so each ship is different.
        const scanSystemOrder = [0, 1, 2, 3];
        world.random.shuffle(scanSystemOrder);

        const getCardId = () => this.getCardId();

        // The reactor cards determine how much baseline power each system gets.
        const {
            reactorPowerHull: initialHullPower,
            reactorPowerReactor: initialReactorPower,
            reactorPowerHelm: initialHelmPower,
            reactorPowerScience: initialSciencePower,
            reactorPowerTactical: initialTacticalPower,
            reactorPowerEngineer: initialEngineerPower,
        } = determineSystemPowerFromReactorCards(setup.reactor.cards);

        this.hullState = new HullState(setup.hull, world, this, initialHullPower ?? 0, getCardId);
        this.reactorState = new ReactorState(setup.reactor, world, this, initialReactorPower ?? 0, getCardId);
        this.helmState = new HelmState(setup.helm, world, this, scanSystemOrder[0], initialHelmPower ?? 0, getCardId);
        this.scienceState = new ScienceState(setup.science, world, this, scanSystemOrder[1], initialSciencePower ?? 0, getCardId);
        this.tacticalState = new TacticalState(setup.tactical, world, this, scanSystemOrder[2], initialTacticalPower ?? 0, getCardId);
        this.engineerState = new EngineerState(setup.engineer, world, this, scanSystemOrder[3], initialEngineerPower ?? 0, getCardId);

        this.systems = new Map<ShipSystem, SystemState>([
            ['hull', this.hullState],
            ['reactor', this.reactorState],
            ['helm', this.helmState],
            ['science', this.scienceState],
            ['tactical', this.tacticalState],
            ['engineer', this.engineerState],
        ]);

        this.engineerState.initSystems();

        for (const system of crewRoleNames) {
            this.engineerState.getTile(system).scienceScanDataChanged.addListener('weakPoint', () => this.updateWeakPoint(system));
        }

        this.updateCardGeneration();
    }

    /** Fired whenever another ship's deflector is used on this one, with which ship it was and what its deflector was loaded with. */
    readonly deflectorReceived = new ListenableEvent<{ source: Ship; cardType: EnemyTargetedCardType }>();

    /**
     * Fired whenever this ship is hit, once its shields (and any shields extended over it) have taken their share, and before the rest is applied.
     * The damage says what hit it, who fired, and the system it landed on. `passedThrough` is how much got past the shields, which may be none.
     */
    readonly hitReceived = new ListenableEvent<{ damage: Damage; passedThrough: number }>();

    private nextCardId = 1;

    getCardId() {
        return this.nextCardId++;
    }

    /**
     * Record that this ship's crew has seen cards of these types: in their deck or hand, or offered in a shop.
     * Only player ships keep track of this (see `PlayerShip.seenCardTypes`); it does nothing for anyone else.
     */
    markCardTypesSeen(_types: Iterable<CardType>) {
        // Only player ships track seen cards.
    }

    @view(ownShipClientRole) @type(HullState) hullState: HullState;
    reactorState: ReactorState;
    @view(ownHelmClientRole) @type(HelmState) helmState: HelmState;
    @view(ownShipClientRole | ownScienceClientRole) @type(ScienceState) scienceState: ScienceState;
    @view(ownShipClientRole | ownTacticalClientRole) @type(TacticalState) tacticalState: TacticalState;
    @view(ownEngineerClientRole) @type(EngineerState) engineerState: EngineerState;

    /**
     * Kept up to date by this ship's science system, but synced to tactical too.
     * Its target is empty while science isn't scanning a ship, as Colyseus can't send a field that's null to only some clients.
     */
    @view(ownScienceClientRole | ownTacticalClientRole) @type(ScannedHullState) readonly scannedHull = new ScannedHullState();

    /** The id of the ship that this one is holding in its tractor beam, or empty (see the Tractor Beam card, which sets it). Everyone can see it. */
    @type('string') tractorTargetId = '';

    private systems: ReadonlyMap<ShipSystem, SystemState>;

    public getSystem(system: ShipSystem): SystemState {
        const systemState = this.systems.get(system);
        if (!systemState) {
            throw new Error(`Ship does not have system ${system}`);
        }
        return systemState;
    }

    /** The system belonging to the given crew member. */
    public getCrewSystem(role: CrewRoleName): CrewSystemState {
        return this.getSystem(role) as CrewSystemState;
    }

    private readonly detectionRange = 100;
    private readonly detectionRangeSq = this.detectionRange ** 2;
    private readonly detectionInterval = 200;
    // Detect surroundings on the first tick, so a ship spawned mid-encounter (e.g. an AI ship) knows what's around it straight away.
    private detectionTimer = this.detectionInterval;

    public tick(deltaTime: number, currentTime: number) {
        super.tick(deltaTime, currentTime);

        if (!this.world.isSimulatingSystems) {
            return;
        }

        this.detectionTimer += deltaTime;
        if (this.detectionTimer >= this.detectionInterval) {
            this.detectionTimer = 0;
            this.updateKnownObjects(currentTime);
        }

        this.reactorState.update(currentTime);
        this.helmState.update(currentTime);
        this.scienceState.update(currentTime);
        this.tacticalState.update(currentTime);
        this.engineerState.update(currentTime);
    }

    updateKnownObjects(currentTime: number) {
        const ownPosition = this.getPosition(currentTime);

        // What's been learned about an object is kept while it's out of range, so look for any that were when they left the game, too: its id will be used again.
        for (const objectId of new Set([...this._knownObjects, ...this.scienceState.systemOrderByTarget.keys(), ...this.tacticalState.subTargetsByTarget.keys()])) {
            if (!this.world.objects.has(objectId)) {
                this.deleteKnownObject(objectId);
            }
        }

        for (const [objectId, object] of this.world.objects.entries()) {
            const objectPosition = object.getPosition(currentTime);
            const isHidden = object instanceof Ship && object.isHiddenFrom(this);
            const isVisible = !isHidden && (distanceSq(ownPosition, objectPosition) <= this.detectionRangeSq || this.isRevealed(objectId, currentTime));

            if (isVisible && !this._knownObjects.has(objectId)) {
                this.addKnownObject(objectId, object);
            } else if (!isVisible && this._knownObjects.has(objectId)) {
                this.removeObjectVisibility(objectId, object);
            }
        }
    }

    /** Whether another ship can't see this one, however close it is, as it's hostile and this one is jamming it. */
    isHiddenFrom(other: Ship): boolean {
        return this.scienceState.isJamming && this.world.factionRegistry.areHostile(this, other);
    }

    /** Have every other ship look for this one straight away, as it has just hidden from them, or stopped. */
    updateWhoSeesThis() {
        for (const other of this.world.objects.values()) {
            if (other !== this && other instanceof Ship) {
                other.updateKnownObjects(this.world.currentTime);
            }
        }
    }

    private readonly _knownObjects = new Set<string>();

    /** Objects that this ship knows of until the given game time, whatever their range (see `revealObject`). */
    private readonly revealedUntil = new Map<string, number>();

    /** Make this ship know of an object, wherever it is, for the given time, rather than only while it's within detection range. */
    revealObject(objectId: string, durationMs: number) {
        const currentTime = this.world.currentTime;
        this.revealedUntil.set(objectId, currentTime + durationMs);
        this.updateKnownObjects(currentTime);
    }

    private isRevealed(objectId: string, currentTime: number): boolean {
        const endTime = this.revealedUntil.get(objectId);
        if (endTime !== undefined && endTime <= currentTime) {
            this.revealedUntil.delete(objectId);
            return false;
        }
        return endTime !== undefined;
    }

    get knownObjects(): ReadonlySet<string> {
        return this._knownObjects;
    }

    protected addKnownObject(objectId: string, object: GameObject) {
        this._knownObjects.add(objectId);

        // Any weak points that were made on it while this ship couldn't see it.
        if (object instanceof Ship && object !== this) {
            for (const system of crewRoleNames) {
                this.tacticalState.showWeakPoint(object, system);
            }
        }
    }

    protected removeObjectVisibility(objectId: string, _object: GameObject) {
        // Out of range: stop active scanning, but retain accumulated knowledge
        // (vulnerabilities and systemOrderByTarget persist until the ship is destroyed).
        this._knownObjects.delete(objectId);
        this.scienceState.unsubscribeFromShip(objectId);
    }

    private deleteKnownObject(objectId: string) {
        // Ship destroyed: full cleanup including all retained knowledge.
        this._knownObjects.delete(objectId);
        this.tacticalState.forgetShip(objectId);
        this.scienceState.forgetShip(objectId);
        this.contactForgotten(objectId);
    }

    /** Called as an object that this ship knew of has left the game, once everything else about it has been forgotten. */
    protected contactForgotten(_objectId: string) {
        // Only player ships label the contacts they know of.
    }

    /** Whether science can find vulnerabilities in this ship's systems. An encounter can turn this off, for a ship that its deflector is needed for something else on. */
    hasVulnerabilities = true;

    /**
     * What each of this ship's systems is weak to, for any that someone has looked at. They're this ship's, not the finder's, so everyone who looks finds the same,
     * until a shot hits the weak point that it opens. Then it's weak to something new.
     */
    private readonly weaknesses = new Map<ShipSystem, DeflectorWeakness>();

    /** What a system is weak to: picked at random the first time it's looked at, whatever anyone's deck can build. */
    getWeakness(system: ShipSystem): DeflectorWeakness {
        let weakness = this.weaknesses.get(system);
        if (!weakness) {
            weakness = {
                modifier: this.random.pick(weaknessModifiers),
                substance: this.random.pick(weaknessSubstances),
                delivery: this.random.pick(weaknessDeliveries),
            };
            this.weaknesses.set(system, weakness);
        }
        return weakness;
    }

    /** Whether a system is still weak to what it was when someone found that, rather than something new, even if that has the same parts. */
    hasWeakness(system: ShipSystem, weakness: DeflectorWeakness): boolean {
        return this.weaknesses.get(system) === weakness;
    }

    /** Make a system weak to the same thing as a real one that this is a mock-up of. */
    copyWeakness(system: ShipSystem, weakness: DeflectorWeakness) {
        this.weaknesses.set(system, weakness);
    }

    /**
     * Start a weak point forming on a system, for a deflector that matched some of what it's weak to. Once it has formed, it opens for a while, and the next shot to hit it does that much more damage, in percent.
     * If there's one there already, a better match raises its bonus, and a worse one leaves it be. Neither changes how long it has left. Returns whether it made any difference.
     */
    startWeakPoint(system: ShipSystem, damageBonus: number): boolean {
        const tile = this.engineerState.getTile(system);
        const effect = tile.hasEffect('weakPoint') ? 'weakPoint' : 'weakPointForming';
        const increase = damageBonus - tile.getEffectLevel(effect);
        if (increase <= 0) {
            return false;
        }

        tile.adjustEffectLevel(effect, increase);
        return true;
    }

    /** How many negative effects are on a system. */
    countNegativeEffects(system: ShipSystem): number {
        return this.engineerState.getTile(system).effects.filter(({ type }) => getSystemEffectDefinition(type).category === SystemEffectCategory.Negative).length;
    }

    /** The weak point on a system, forming or open, if it has one. */
    getWeakPoint(system: ShipSystem): WeakPointInfo | null {
        const effect = this.engineerState.getTile(system).effects.find(({ type }) => type === 'weakPoint' || type === 'weakPointForming');
        return effect ? { damageBonus: effect.level, isOpen: effect.type === 'weakPoint', progress: effect.progress } : null;
    }

    /** Called as a shot aimed at a weak point hits this ship. Uses the weak point up, and returns the damage the shot now does: no more than it did, if it has closed or another shot got there first. */
    hitWeakPoint(system: ShipSystem, damage: number): number {
        const weakPoint = this.getWeakPoint(system);
        if (!weakPoint?.isOpen) {
            return damage;
        }

        // First, so that anyone who's told that the weak point has gone sees that there's another weakness to find.
        this.weaknesses.delete(system);
        this.engineerState.getTile(system).removeEffect('weakPoint', 'expired');
        return Math.round(damage * (1 + weakPoint.damageBonus / 100));
    }

    /** The systems that other ships have been told have a weak point. */
    private readonly shownWeakPoints = new Set<ShipSystem>();

    /** Called whenever anything about a system changes. If that's a weak point, the tactical and science of every other ship are told. This ship's own crew only see it as an effect, on the engineer's tile. */
    private updateWeakPoint(system: ShipSystem) {
        if (this.getWeakPoint(system)) {
            this.shownWeakPoints.add(system);
        } else if (!this.shownWeakPoints.delete(system)) {
            return;
        }

        for (const other of this.world.objects.values()) {
            if (other !== this && other instanceof Ship) {
                other.tacticalState.showWeakPoint(this, system);
                other.scienceState.weakPointChanged(this);
            }
        }
    }

    /** Whether nothing can hurt this ship just now, though it's still in the game. */
    get isBeyondReach(): boolean {
        return false;
    }

    override damage(damage: Damage): number {
        if (this.isBeyondReach) {
            return 0;
        }

        // An unaimed hit lands on a system picked at random. The pick is made for an aimed hit too, and not used,
        // so that every hit uses up the same random numbers, and aiming doesn't change what comes out of the game's random after it.
        const randomSystem = this.random.pick(shipSystems);
        if (!damage.targetSystem) {
            const unidentifiedSystems = this.getSystemsUnidentifiedByTelemetry(damage);

            if (unidentifiedSystems.length > 0) {
                damage.targetSystem = this.random.pick(unidentifiedSystems);
            } else {
                // A hit that spares the hull can't land on it, so picks again from the other systems.
                damage.targetSystem = damage.sparesHull && randomSystem === 'hull' ? this.random.pick(shipSystems.filter(system => system !== 'hull')) : randomSystem;
            }
        }

        // A friendly ship that has extended its shields over this one takes the hit on them first. Whatever they let through then meets this ship's own.
        const extender = this.findShieldExtender();
        const remainingAmount = this.hullState.damageShields(extender
            ? { ...damage, amount: extender.hullState.damageShields(damage) }
            : damage);

        // Before applying the damage, as that could destroy the ship.
        this.wasHit({ damage: remainingAmount, system: damage.targetSystem });
        this.hitReceived.triggerListeners({ damage, passedThrough: remainingAmount });

        let targetSystemDamage: number;

        if (damage.targetSystem === 'hull') {
            // If targeting the hull, or it's what was randomly picked, all damage goes there.
            targetSystemDamage = remainingAmount;
        } else if (damage.sparesHull) {
            // The hull takes none of it: the system takes what would have been shared with it.
            targetSystemDamage = remainingAmount;
        } else {
            // TODO: Torpedo weapons should do more damage to the hull than energy weapons,
            // which should do more damage to the targeted system.
            const hullDamageScale = 0.4;

            const systemDamageScale = 1 - hullDamageScale;

            targetSystemDamage = Math.ceil(remainingAmount * systemDamageScale);
            const hullDamage = remainingAmount - targetSystemDamage;

            this.hullState.applyDamage.invoke(hullDamage);
        }

        const targetSystem = this.getSystem(damage.targetSystem);

        targetSystem
            .applyDamage.invoke(targetSystemDamage);

        for (const trait of damage.traits) {
            applyWeaponTrait(trait, targetSystem, damage);
        }

        return remainingAmount;
    }

    /** The crew systems of this ship that a hit with the `telemetry` trait has yet to identify for the ship that fired it, one of which it'll land on if it isn't aimed. None for any other hit. */
    private getSystemsUnidentifiedByTelemetry(damage: Damage): CrewRoleName[] {
        const shooter = damage.sourceId && damage.traits.includes('telemetry') ? this.world.objects.get(damage.sourceId) : undefined;
        return shooter instanceof Ship
            ? crewRoleNames.filter(system => !shooter.scienceState.hasRevealed(this, system))
            : [];
    }

    /** Whether this ship's shields are extended over nearby friendly ships just now (see the Extend Shields card). */
    get hasExtendedShields(): boolean {
        return this.engineerState.getTile('hull').hasEffect('shieldsExtended');
    }

    /** The nearest friendly ship that is close enough, and has its shields extended, to take a hit meant for this one. */
    private findShieldExtender(): Ship | undefined {
        const currentTime = this.world.currentTime;
        const ownPosition = this.getPosition(currentTime);
        const registry = this.world.factionRegistry;
        let nearest: Ship | undefined;
        let nearestDistanceSq = extendedShieldsRange ** 2;

        for (const other of this.world.objects.values()) {
            if (other === this || !(other instanceof Ship) || !other.hasExtendedShields || registry.getRelationship(this, other) !== RelationshipType.Friendly) {
                continue;
            }

            const otherDistanceSq = distanceSq(ownPosition, other.getPosition(currentTime));
            if (otherDistanceSq <= nearestDistanceSq) {
                nearest = other;
                nearestDistanceSq = otherDistanceSq;
            }
        }

        return nearest;
    }

    /** The nearest other ship within the given distance that this one is friendly with, if any. */
    nearestFriendlyShip(range: number): Ship | undefined {
        const currentTime = this.world.currentTime;
        const ownPosition = this.getPosition(currentTime);
        const registry = this.world.factionRegistry;
        let nearest: Ship | undefined;
        let nearestDistanceSq = range ** 2;

        for (const other of this.world.objects.values()) {
            if (other === this || !(other instanceof Ship) || registry.getRelationship(this, other) !== RelationshipType.Friendly) {
                continue;
            }

            const otherDistanceSq = distanceSq(ownPosition, other.getPosition(currentTime));
            if (otherDistanceSq <= nearestDistanceSq) {
                nearest = other;
                nearestDistanceSq = otherDistanceSq;
            }
        }

        return nearest;
    }

    /** Every other ship within the given distance, whatever its relationship to this one. */
    shipsWithin(range: number): Ship[] {
        const currentTime = this.world.currentTime;
        const ownPosition = this.getPosition(currentTime);
        const rangeSq = range ** 2;

        return [...this.world.objects.values()].filter((other): other is Ship => other !== this
            && other instanceof Ship
            && distanceSq(ownPosition, other.getPosition(currentTime)) <= rangeSq);
    }

    /** Called whenever this ship is hit, just before the damage is applied. */
    protected wasHit(_hit: ShipHit) { }

    override destroy() {
        // More damage can still reach a ship that has gone, such as the rest of the hit that destroyed it.
        if (!this.isInGame || this.isBeyondReach) {
            return;
        }

        // Broadcast explosion effect before removal.
        this.world.broadcastWeaponEffect({
            type: 'explosion',
            sourceId: this.id,
            appearance: this.appearance,
            position: this.getPosition(this.world.currentTime),
            startTime: this.world.currentTime,
        });

        // Clean up any active science scans.
        this.scienceState.unsubscribeFromShip();

        super.destroy();
    }

    /** Show this ship jumping to warp, to everyone who can see it. That's all this does: whether the ship then goes anywhere is up to the caller. */
    showWarpAway() {
        this.world.broadcastWeaponEffect({
            type: 'warpAway',
            sourceId: this.id,
            appearance: this.appearance,
            position: this.getPosition(this.world.currentTime),
            startTime: this.world.currentTime,
        });
    }

    /**
     * Update the card generation timers displayed for each crew system. No cards are drawn outside an encounter, so there are no timers then.
     */
    updateCardGeneration() {
        if (this.world.isSimulatingSystems) {
            this.updateCrewCardGeneration();
        } else {
            this.clearCrewCardGeneration();
        }
    }

    /** Start card draws and generation timers over, at the beginning of an encounter. */
    startEncounter() {
        this.detectionTimer = 0;
        this.reactorState.resetCardGeneration();
        this.clearCrewCardGeneration();
        this.dealInitialHands();
        this.hullState.restoreShields();

        // Unconditional, as this runs just before the campaign enters the encounter phase.
        this.updateCrewCardGeneration();
    }

    /** Draw each system's initial hand from its deck. Ships hold no cards in hand until this is called, e.g. by `startEncounter`. */
    dealInitialHands() {
        for (const system of this.systems.values()) {
            system.dealInitialHand();
        }
    }

    private updateCrewCardGeneration() {
        this.helmState.updateCardGeneration();
        this.scienceState.updateCardGeneration();
        this.tacticalState.updateCardGeneration();
        this.engineerState.updateCardGeneration();
    }

    private clearCrewCardGeneration() {
        this.helmState.resetCardGeneration();
        this.scienceState.resetCardGeneration();
        this.tacticalState.resetCardGeneration();
        this.engineerState.resetCardGeneration();
    }

    cleanupAfterEncounter() {
        // Every effect is cleared, undoing whatever it did, before any system is tidied up: repairing a reactor card changes the effects on the system it powers.
        for (const tile of this.engineerState.systems) {
            tile.clearEffects();
        }

        for (const system of this.systems.values()) {
            system.cleanupAfterEncounter();
        }

        this.weaknesses.clear();

        // Last, as repairing the reactor's cards or changing its power updates these.
        this.clearCrewCardGeneration();
    }

    fullyRepair() {
        for (const system of this.systems.values()) {
            system.fullyRepair();
        }
    }
}

function determineSystemPowerFromReactorCards(cards: UntargetedCardType[]) {
    // Count how many cards of each type the reactor has, as this determines the baseline power each system gets.
    return cards.reduce((counts, cardType) => {
        counts[cardType] = (counts[cardType] || 0) + 1;
        return counts;
    }, {} as Record<UntargetedCardType, number>);
}
