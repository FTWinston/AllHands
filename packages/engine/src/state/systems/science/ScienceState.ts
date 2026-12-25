import { ArraySchema, MapSchema, type } from '@colyseus/schema';
import { DeflectorEffectDelivery, DeflectorEffectModifier, DeflectorEffectSubstance } from 'common-data/features/cards/types/CardDefinition';
import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardType, EnemyTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { deflectorSlotParts, isDeflectorSlotName } from 'common-data/features/cards/utils/deflectorSlots';
import { countMatchingParts, DeflectorWeakness, getWeaknessCardType, weaknessDeliveries, weaknessModifiers, weaknessSubstances, weakPointDamageBonuses } from 'common-data/features/cards/utils/deflectorWeakness';
import { SectorDestinationInfo } from 'common-data/features/sectors/types/SectorDestinationInfo';
import { CrewRoleName, crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { engineerSystem, helmSystem, scienceSystem, shipSystems, ShipSystem, tacticalSystem } from 'common-data/features/ships/types/ShipSystem';
import { shieldTuningEffects } from 'common-data/features/ships/utils/shieldStats';
import { SystemSetupInfo, ScienceSystemInfo } from 'common-data/features/space/types/GameObjectInfo';
import { EngineCardDefinition, EngineScanTargetCardDefinition, EngineEnemyTargetCardDefinition } from 'src/cards/EngineCardDefinition';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { resolveParameters } from 'src/cards/resolveParameters';
import { CardState } from 'src/state/CardState';
import { SectorDestinationState } from 'src/state/SectorDestinationState';
import { SensorGhost } from 'src/state/SensorGhost';
import { Ship } from 'src/state/Ship';
import { CrewSystemState } from '../CrewSystemState';
import { HullSystemTile } from '../engineer/HullSystemTile';
import { ScannedEngineerState } from './ScannedEngineerState';
import { ScannedHelmState } from './ScannedHelmState';
import { ScannedHullState } from './ScannedHullState';
import { ScannedScienceState } from './ScannedScienceState';
import { ScannedSystemOrderState } from './ScannedSystemOrderState';
import { ScannedSystemState } from './ScannedSystemState';
import { ScannedTacticalState } from './ScannedTacticalState';
import type { World } from 'src/state/World';

/** How much Insight science gains for each thing it learns about a ship it's scanning. */
const insightForReveal = 1;
const insightForReadingHand = 1;
const insightForVulnerability = 2;

/** A vulnerability that science has found on a ship's system, which lasts until a shot hits the weak point it opens. */
interface FoundVulnerability {
    weakness: DeflectorWeakness;
    /** How much more damage, in percent, the next shot to hit its weak point does. Zero until a deflector opens it. */
    damageBonus: number;
}

type ScienceSlotField = 'modifierSlotCard' | 'substanceSlotCard' | 'deliverySlotCard';

export class ScienceState extends CrewSystemState implements ScienceSystemInfo {
    constructor(setup: SystemSetupInfo, world: World, ship: Ship, scannedSystemIndex: number, initialPowerLevel: number, getCardId: () => number) {
        super(setup, 'science', world, ship, scannedSystemIndex, initialPowerLevel, getCardId);
        this.deflectorCardId = getCardId();
        this.deflectorCard = new CardState(this.deflectorCardId, this.determineDeflectorCardType(null, null, null));
    }

    private readonly deflectorCardId: number;

    @type(CardState) modifierSlotCard: CardState | null = null;
    @type(CardState) substanceSlotCard: CardState | null = null;
    @type(CardState) deliverySlotCard: CardState | null = null;

    @type(CardState) deflectorCard: CardState;
    /** The deflector that would best open up the system being scanned, as its card, if science has found a vulnerability there. */
    @type('string') identifiedVulnerability: EnemyTargetedCardType | null = null;
    /** How much more damage, in percent, the next shot to hit that system's weak point does. Zero until a deflector opens it. */
    @type('uint8') weakPointBonus = 0;
    /** Whether the system being scanned has a vulnerability that science hasn't found yet. */
    @type('boolean') canFindVulnerability = false;

    /**
     * Every vulnerability that science has found, by the ship's id, then the system. They're kept while it scans something else.
     * Only the scanned system's is synced (see `showVulnerability`).
     */
    private readonly vulnerabilities = new Map<string, Map<ShipSystem, FoundVulnerability>>();

    @type(ScannedHelmState) scannedHelm: ScannedHelmState | null = null;
    @type(ScannedTacticalState) scannedTactical: ScannedTacticalState | null = null;
    @type(ScannedScienceState) scannedScience: ScannedScienceState | null = null;
    @type(ScannedEngineerState) scannedEngineer: ScannedEngineerState | null = null;

    scannedShip: Ship | null = null;
    @type('string') scannedShipId: string | null = null;

    /**
     * Each ship has a system order, for scanning, so you don't know which is which when you first meet it.
     * This holds the order of each ship's systems that you've identified, keyed by ship ID, so that you still know what a system was when it is obscured.
     * Retained when a ship goes out of range; cleared only when a ship is destroyed (via forgetShip).
     * Sent to the client so the Science display can show the correct layout for any viewed ship.
     */
    @type({ map: ScannedSystemOrderState }) systemOrderByTarget = new MapSchema<ScannedSystemOrderState>();

    /** Long range sensor readings of the nodes the ship can travel to next; empty except on the sector map. */
    @type([SectorDestinationState]) destinations = new ArraySchema<SectorDestinationState>();

    /**
     * How much Insight science holds: the level of the `insight` effect on this system, gained by scanning and spent by some cards.
     * The effect sets this (see `insightLevelChanged`). It's held here too as science's own client can't see the system's effects.
     */
    @type('uint8') insight = 0;

    /**
     * The game time at which science last found a sensor ghost where it expected a ship, by playing a scan or its deflector on it. Zero until it does.
     * Its client shows a message for a short while after (see `exposeGhost`).
     */
    @type('number') ghostExposedTime = 0;

    /** Whatever science played on a sensor ghost found nothing there, which its client is told, as well as the ghost vanishing. */
    protected override exposeGhost(ghost: SensorGhost) {
        super.exposeGhost(ghost);
        this.ghostExposedTime = this.getWorld().currentTime;
    }

    /** Called by the `insight` effect whenever its level changes, to keep this system's Insight in step with it. */
    insightLevelChanged(level: number) {
        this.insight = level;
    }

    /** Gain Insight, up to the effect's maximum level. */
    gainInsight(amount: number) {
        this.adjustEffectLevel('insight', amount);
    }

    /** Spend Insight. Returns false, spending nothing, if science holds less than the amount. */
    spendInsight(amount: number): boolean {
        if (this.insight < amount) {
            return false;
        }

        this.adjustEffectLevel('insight', -amount);
        return true;
    }

    /** The system that science is scanning now, and the ship it's on, or null if it isn't scanning a system. */
    getScannedSystemTarget(): { ship: Ship; system: CrewRoleName } | null {
        if (!this.scannedShip) {
            return null;
        }

        const system = crewRoleNames.find(role => this.getScannedSystem(role) !== null);
        return system ? { ship: this.scannedShip, system } : null;
    }

    setDestinations(destinations: readonly SectorDestinationInfo[]) {
        this.destinations.clear();
        this.destinations.push(...destinations.map(destination => new SectorDestinationState(destination)));
    }

    /**
     * Unsubscribe from all scans targeting the given ship, e.g. when it goes out of range or is destroyed.
     */
    unsubscribeFromShip(targetId: string | null = null): void {
        if (targetId === null || this.scannedShip?.id === targetId) {
            this.unsubscribeFromHull();
            this.unsubscribeFromHelm();
            this.unsubscribeFromTactical();
            this.unsubscribeFromScience();
            this.unsubscribeFromEngineer();

            this.scannedShip = null;
            this.scannedShipId = null;
            this.showVulnerability();
            this.scienceScanDataChanged.invoke();
        }
    }

    /**
     * Called when a ship is destroyed. Stops active scanning and removes all retained knowledge
     * (system order history and vulnerabilities) for that ship.
     */
    forgetShip(targetId: string): void {
        this.unsubscribeFromShip(targetId);
        this.systemOrderByTarget.delete(targetId);
        this.vulnerabilities.delete(targetId);
    }

    /**
     * Subscribe to live updates from a system on a target ship.
     * Automatically unsubscribes from targeting any other ship, optionally also unsubscribes from other systems on the same ship.
     */
    subscribeToSystem(targetShip: Ship, system: ShipSystem, options: { keepOtherSystems?: boolean; gainInsight?: boolean } = {}): void {
        if (this.scannedShip && this.scannedShip.id !== targetShip.id) {
            this.unsubscribeFromShip();
        } else if (!options.keepOtherSystems) {
            if (system !== 'helm') {
                this.unsubscribeFromHelm();
            }
            if (system !== 'engineer') {
                this.unsubscribeFromEngineer();
            }
            if (system !== 'science') {
                this.unsubscribeFromScience();
            }
            if (system !== 'tactical') {
                this.unsubscribeFromTactical();
            }
        }

        if (this.scannedShipId !== targetShip.id) {
            this.scannedShip = targetShip;
            this.scannedShipId = targetShip.id;
            this.subscribeToHull(targetShip);
        }

        switch (system) {
            case 'helm':
                this.subscribeToHelm(targetShip);
                break;
            case 'tactical':
                this.subscribeToTactical(targetShip);
                break;
            case 'science':
                this.subscribeToScience(targetShip);
                break;
            case 'engineer':
                this.subscribeToEngineer(targetShip);
                break;
            default:
                console.warn('Cannot scan system: ' + system);
                return;
        }

        this.showVulnerability();

        // Whoever is scanning this ship's science can see if it's them that it's scanning.
        this.scienceScanDataChanged.invoke();

        this.notifyTacticalSystemKnowledge(targetShip);

        // Revealing a system teaches science something, whichever card did it.
        if (options.gainInsight ?? true) {
            this.gainInsight(insightForReveal);
        }
    }

    /**
     * Learn which of a ship's systems is the given one, as scanning it would, but without scanning it: whatever science is scanning now, it goes on scanning.
     * Teaches science something, as a scan does, unless it knew already.
     */
    identifySystem(targetShip: Ship, system: CrewRoleName): void {
        if (this.hasRevealed(targetShip, system)) {
            return;
        }

        const { scannedSystemIndex } = targetShip.getSystem(system) as CrewSystemState;
        this.updateSystemOrder(targetShip.id, scannedSystemIndex, shipSystems.indexOf(system));
        this.notifyTacticalSystemKnowledge(targetShip);
        this.gainInsight(insightForReveal);
    }

    /** Whether science has already revealed a system of a ship in this encounter, whether or not it's still scanning it. */
    hasRevealed(targetShip: Ship, system: ShipSystem): boolean {
        return this.systemOrderByTarget.get(targetShip.id)?.order.includes(shipSystems.indexOf(system)) ?? false;
    }

    /** Reveal every crew system of a ship at once, and scan them all. Together they teach science one thing, rather than one for each. */
    revealAllSystems(targetShip: Ship): void {
        crewRoleNames.forEach((role, index) => {
            this.subscribeToSystem(targetShip, role, { keepOtherSystems: true, gainInsight: index === 0 });
        });
    }

    /** Whether the ship's science is jamming the scans of other ships. */
    get isJamming(): boolean {
        return this.hasEffect('jammed');
    }

    /** Whether scans of the target ship by this one fail, because the target is jamming them. A ship can always scan itself. */
    private isJammedBy(target: Ship): boolean {
        return target !== this.getShip() && target.scienceState.isJamming;
    }

    /**
     * Identifies this ship's listener on the scanned ship's hull, which (unlike its systems) science keeps watching until it scans another ship.
     * Science's scan of the target's engineer system also listens to this tile (keyed by this ship's id), so the hull listener needs its own id.
     */
    private get hullListenerId() {
        return `${this.getShip().id}/hull`;
    }

    private unsubscribeFromHull(): void {
        const state = this.getShip().scannedHull;
        if (state.targetId) {
            if (this.scannedShip) {
                this.scannedShip.engineerState.getTile('hull').scienceScanDataChanged.removeListener(this.hullListenerId);
            }

            state.targetId = '';
            state.health = 0;
            state.maxHealth = 0;
            state.shield = 0;
            state.maxShield = 0;
            state.shieldTuning = null;
        }
    }

    private subscribeToHull(targetShip: Ship): void {
        this.unsubscribeFromHull();
        const source = targetShip.engineerState.getTile('hull');
        const state = this.getShip().scannedHull;
        state.targetId = targetShip.id;
        this.copyHullData(state, source);
        source.scienceScanDataChanged.addListener(
            this.hullListenerId,
            () => {
                this.copyHullData(state, source);
            }
        );
    }

    private unsubscribeFromHelm(): void {
        this.scannedHelm?.stopListening();
        this.scannedHelm = null;
    }

    private unsubscribeFromTactical(): void {
        this.scannedTactical?.stopListening();
        this.scannedTactical = null;
    }

    private unsubscribeFromScience(): void {
        this.scannedScience?.stopListening();
        this.scannedScience = null;
    }

    private unsubscribeFromEngineer(): void {
        this.scannedEngineer?.stopListening();
        this.scannedEngineer = null;
    }

    private subscribeToHelm(targetShip: Ship): void {
        this.unsubscribeFromHelm();
        this.scannedHelm = this.startScan(new ScannedHelmState(targetShip.helmState, this.getShip().id), helmSystem);
    }

    private subscribeToTactical(targetShip: Ship): void {
        this.unsubscribeFromTactical();
        this.scannedTactical = this.startScan(new ScannedTacticalState(targetShip.tacticalState, this.getShip().id), tacticalSystem);
    }

    private subscribeToScience(targetShip: Ship): void {
        this.unsubscribeFromScience();
        this.scannedScience = this.startScan(new ScannedScienceState(targetShip.scienceState, this.getShip().id), scienceSystem);
    }

    private subscribeToEngineer(targetShip: Ship): void {
        this.unsubscribeFromEngineer();
        this.scannedEngineer = this.startScan(new ScannedEngineerState(targetShip.engineerState, this.getShip().id), engineerSystem);
    }

    /** Record where the scanned system sits in the target's scan order, and have its scan keep itself up to date. */
    private startScan<T extends ScannedSystemState>(scan: T, systemId: number): T {
        this.updateSystemOrder(scan.targetId, scan.scannedSystemIndex, systemId);
        scan.startListening();
        return scan;
    }

    private notifyTacticalSystemKnowledge(targetShip: Ship): void {
        const shipOrder = this.systemOrderByTarget.get(targetShip.id);
        const identifiedSystems: ShipSystem[] = shipOrder
            ? [...shipOrder.order].filter(v => v !== 0).map(v => shipSystems[v])
            : [];
        this.getShip().tacticalState.setSystemSubTargets(targetShip.id, identifiedSystems);
    }

    private updateSystemOrder(targetId: string, scannedSystemIndex: number, systemId: number): void {
        let targetSystemOrder = this.systemOrderByTarget.get(targetId);
        if (!targetSystemOrder) {
            targetSystemOrder = new ScannedSystemOrderState();
            this.systemOrderByTarget.set(targetId, targetSystemOrder);
        }

        targetSystemOrder.order[scannedSystemIndex] = systemId;
    }

    private copyHullData(state: ScannedHullState, source: HullSystemTile): void {
        state.health = source.health;
        state.maxHealth = source.maxHealth;
        state.shield = source.shield;
        state.maxShield = source.maxShield;
        state.shieldTuning = shieldTuningEffects.find(tuning => source.hasEffect(tuning)) ?? null;
    }

    public closeScan() {
        this.unsubscribeFromHelm();
        this.unsubscribeFromTactical();
        this.unsubscribeFromScience();
        this.unsubscribeFromEngineer();
        this.showVulnerability();
        this.scienceScanDataChanged.invoke();
    }

    override playCard(cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string): EngineCardDefinition | null {
        // If the deflector card is being played against an enemy, handle it separately, as it's not in the hand.
        if (targetType === 'enemy' && cardId === this.deflectorCardId && this.deflectorCard !== null) {
            return this.playDeflectorCard(targetId);
        }

        return super.playCard(cardId, cardType, targetType, targetId);
    }

    private playDeflectorCard(targetId: string): EngineCardDefinition | null {
        if (!this.deflectorCard) {
            return null;
        }

        const cardDefinition = getCardDefinition(this.deflectorCard.type) as EngineEnemyTargetCardDefinition;
        const parameters = resolveParameters(cardDefinition.parameters, this.deflectorCard.modifiers);
        const resolvedCost = parameters['cost'];

        if (this.powerLevel < resolvedCost) {
            console.warn('insufficient power to play deflector card');
            return null;
        }

        const target = this.resolveTarget(targetId);
        if (!target) {
            console.warn('target not found: ' + targetId);
            return null;
        }

        // The deflector finds nothing at a sensor ghost, which vanishes, but is used as it is on anything else.
        if (target instanceof SensorGhost) {
            this.exposeGhost(target);
        } else if (!cardDefinition.play(this.getWorld(), this.getShip(), target, null, parameters)) {
            console.log('deflector card refused to play');
            return null;
        }

        const { x, y } = target.getPosition(this.getWorld().currentTime);
        this.getWorld().broadcastWeaponEffect({
            type: 'shot',
            weapon: this.deflectorCard.type,
            sourceId: this.getShip().id,
            targetId: target.id,
            targetPosition: { x, y },
            startTime: this.getWorld().currentTime,
        });

        if (target instanceof Ship) {
            target.deflectorReceived.triggerListeners({ source: this.getShip(), cardType: this.deflectorCard.type as EnemyTargetedCardType });
        }

        // The main deflector card has been played, and should be expended.
        this.handlePlayedCard(this.deflectorCard, -1, false);

        // Cards in deflector slots should be discarded when the deflector is activated, which leaves it with nothing loaded.
        this.emptySlot('modifierSlotCard');
        this.emptySlot('substanceSlotCard');
        this.emptySlot('deliverySlotCard');
        this.updateDeflectorCard();

        return cardDefinition;
    }

    /**
     * Load the deflector directly, with nothing in its slots. This is for a ship whose deflector is there to be read by whoever scans it.
     * It lasts until something is played into a slot, or the deflector is used.
     */
    presetDeflector(modifier: DeflectorEffectModifier | null, substance: DeflectorEffectSubstance | null, delivery: DeflectorEffectDelivery | null) {
        const cardType = this.determineDeflectorCardType(modifier, substance, delivery);

        if (this.deflectorCard.type !== cardType) {
            this.deflectorCard = new CardState(this.deflectorCardId, cardType, this.deflectorCard.modifiers);
            this.scienceScanDataChanged.invoke();
        }
    }

    unmountModifierCard() {
        this.unmountSlotCard('modifierSlotCard');
    }

    unmountSubstanceCard() {
        this.unmountSlotCard('substanceSlotCard');
    }

    unmountDeliveryCard() {
        this.unmountSlotCard('deliverySlotCard');
    }

    private unmountSlotCard(slot: ScienceSlotField) {
        if (this.emptySlot(slot)) {
            this.updateDeflectorCard();
        }
    }

    /** Take the card out of a slot, returning whether there was one. The deflector then has to be updated to match (see `updateDeflectorCard`). */
    private emptySlot(slot: ScienceSlotField): boolean {
        const card = this[slot];
        if (card === null) {
            return false;
        }

        // Empty the slot before the card goes anywhere else, so it's never synced as being in two places at once.
        // (That used to crash Colyseus's encoder: https://github.com/colyseus/schema/pull/259)
        this[slot] = null;
        this.cardPool.markUnslotted(card);
        this.putCardAway(card, -1, false);
        return true;
    }

    override playScanCardReveal(cardDefinition: EngineScanTargetCardDefinition, targetId: string, systemIndex: number, parameters: CardParameters): boolean {
        const target = this.resolveTarget(targetId);
        if (!target || !(target instanceof Ship)) {
            console.warn('invalid scan reveal target: ' + targetId);
            return false;
        }

        if (this.isJammedBy(target)) {
            console.log('scan is jammed');
            return false;
        }

        const crewSystems: Array<[ShipSystem, CrewSystemState]> = [
            ['helm', target.helmState],
            ['science', target.scienceState],
            ['tactical', target.tacticalState],
            ['engineer', target.engineerState],
        ];

        const match = crewSystems.find(([, state]) => state.scannedSystemIndex === systemIndex);
        if (!match) {
            console.warn('no system in scan slot: ' + targetId);
            return false;
        }

        if (!cardDefinition.revealSystem(this.getWorld(), this.getShip(), target, match[0], parameters)) {
            console.log('card refused to play');
            return false;
        }

        return true;
    }

    override playScanCardIdentify(cardDefinition: EngineScanTargetCardDefinition, targetId: string, system: CrewRoleName, parameters: CardParameters): boolean {
        const target = this.resolveTarget(targetId);
        if (!target || !(target instanceof Ship)) {
            console.warn('invalid scan vulnerability target: ' + targetId);
            return false;
        }

        if (this.isJammedBy(target)) {
            console.log('scan is jammed');
            return false;
        }

        if (!this.isVulnerabilityUnknown(target, system)) {
            console.log('no vulnerability to find on ' + system);
            return false;
        }

        if (!cardDefinition.findVulnerability(this.getWorld(), this.getShip(), target, system, parameters)) {
            console.log('card refused to play');
            return false;
        }

        return true;
    }

    override playScanCardReadHand(targetId: string, system: CrewRoleName): boolean {
        const target = this.resolveTarget(targetId);
        if (!target || !(target instanceof Ship)) {
            console.warn('invalid scan hand target: ' + targetId);
            return false;
        }

        if (this.isJammedBy(target)) {
            console.log('scan is jammed');
            return false;
        }

        if (!this.readHand(target, system)) {
            console.log('cannot read hand of ' + system);
            return false;
        }

        return true;
    }

    /**
     * Read the hand of a system that science is scanning, so it can see the cards that system will play next.
     * It's only seen while science goes on scanning that system. Returns false if science isn't scanning it, or has already read its hand.
     */
    readHand(target: Ship, system: CrewRoleName): boolean {
        const scanned = this.getScannedSystem(system);
        if (!scanned || scanned.targetId !== target.id) {
            return false;
        }

        if (!scanned.readHand()) {
            return false;
        }

        this.gainInsight(insightForReadingHand);
        return true;
    }

    /** The scan of one of the scanned ship's systems, or null if science isn't scanning that system. */
    private getScannedSystem(system: CrewRoleName): ScannedSystemState | null {
        switch (system) {
            case 'helm':
                return this.scannedHelm;
            case 'tactical':
                return this.scannedTactical;
            case 'science':
                return this.scannedScience;
            case 'engineer':
                return this.scannedEngineer;
        }
    }

    /** Whether a ship's system has a vulnerability that science hasn't found yet. Once its weak point has been hit, there's another to find. */
    isVulnerabilityUnknown(target: Ship, system: ShipSystem): boolean {
        return target.hasVulnerabilities && !this.vulnerabilities.get(target.id)?.has(system);
    }

    /**
     * Find a vulnerability on a system of the target ship: a deflector to open it with, that has nothing to do with what science's own deck can build.
     * This gains Insight, unless it was Insight that paid for it. Returns false if there's none, or science knows it already.
     */
    findVulnerability(target: Ship, system: ShipSystem, gainInsight = true): boolean {
        if (!this.isVulnerabilityUnknown(target, system)) {
            return false;
        }

        const { random } = this.getWorld();
        const weakness: DeflectorWeakness = {
            modifier: random.pick(weaknessModifiers),
            substance: random.pick(weaknessSubstances),
            delivery: random.pick(weaknessDeliveries),
        };

        const known = this.vulnerabilities.get(target.id) ?? new Map<ShipSystem, FoundVulnerability>();
        known.set(system, { weakness, damageBonus: 0 });
        this.vulnerabilities.set(target.id, known);
        this.showVulnerability();

        if (gainInsight) {
            this.gainInsight(insightForVulnerability);
        }
        return true;
    }

    /**
     * Called as this ship's deflector hits a hostile ship, or an Inverted one is fired that would have hit it otherwise. If science is scanning a system of that ship, and has found its vulnerability, this opens a weak point there
     * for tactical to aim at: the more parts of it the deflector matches, the more damage the next shot to hit it does.
     * It goes by the ship that's hit, not which of its systems are, so a deflector with a part missing still counts for the parts it has.
     * A better match raises the bonus of a weak point that's already open, and a worse one leaves it be.
     */
    deflectorHit(target: Ship, parts: Parameters<typeof countMatchingParts>[1]) {
        const scanned = this.getScannedSystemTarget();
        const found = scanned?.ship === target ? this.vulnerabilities.get(target.id)?.get(scanned.system) : undefined;
        if (!scanned || !found) {
            return;
        }

        const damageBonus = weakPointDamageBonuses[countMatchingParts(found.weakness, parts)];
        if (damageBonus > found.damageBonus && this.getShip().tacticalState.openWeakPoint(target.id, scanned.system, damageBonus)) {
            found.damageBonus = damageBonus;
            this.showVulnerability();
        }
    }

    /** Called once a shot has hit the weak point that a vulnerability opened, which uses both up. */
    vulnerabilityUsed(targetId: string, system: ShipSystem) {
        this.vulnerabilities.get(targetId)?.delete(system);
        this.showVulnerability();
    }

    /** Know of the same vulnerabilities as another ship's science does, on ships with the same ids: for a mock-up of it. */
    copyVulnerabilities(from: ScienceState) {
        this.vulnerabilities.clear();
        for (const [targetId, systems] of from.vulnerabilities) {
            this.vulnerabilities.set(targetId, new Map([...systems].map(([system, found]) => [system, { ...found }])));
        }
        this.showVulnerability();
    }

    /** Have what's synced about vulnerabilities match the system being scanned, whenever that or what's known of it has changed. */
    private showVulnerability() {
        const scanned = this.getScannedSystemTarget();
        const found = scanned ? this.vulnerabilities.get(scanned.ship.id)?.get(scanned.system) : undefined;

        this.identifiedVulnerability = found ? getWeaknessCardType(found.weakness) : null;
        this.weakPointBonus = found?.damageBonus ?? 0;
        this.canFindVulnerability = !!scanned && this.isVulnerabilityUnknown(scanned.ship, scanned.system);
    }

    override playCardIntoDeflectorSlot(card: CardState, cardDefinition: EngineScanTargetCardDefinition, slotId: string, parameters: CardParameters): boolean {
        if (!isDeflectorSlotName(slotId)) {
            console.warn('unknown science slot: ' + slotId);
            return false;
        }

        if (!cardDefinition[deflectorSlotParts[slotId]]) {
            console.log(`card cannot be played into the ${slotId} slot`);
            return false;
        }

        const slot: ScienceSlotField = `${slotId}SlotCard`;

        if (!cardDefinition.load(this.getWorld(), this.getShip(), slotId, parameters)) {
            console.log('card refused to load');
            return false;
        }

        // Fill the slot before returning a displaced card to the hand, so the card is never in both at once.
        const previousCard = this[slot];
        this[slot] = card;
        this.cardPool.markSlotted(card);

        if (previousCard) {
            this.cardPool.markUnslotted(previousCard);
            this.returnCardToHand(previousCard);
        }
        this.updateDeflectorCard();
        return true;
    }

    private updateDeflectorCard(): void {
        const modifier = this.modifierSlotCard
            ? (getCardDefinition(this.modifierSlotCard.type) as EngineScanTargetCardDefinition).deflectorModifier
            : null;

        const substance = this.substanceSlotCard
            ? (getCardDefinition(this.substanceSlotCard.type) as EngineScanTargetCardDefinition).deflectorSubstance
            : null;

        const delivery = this.deliverySlotCard
            ? (getCardDefinition(this.deliverySlotCard.type) as EngineScanTargetCardDefinition).deflectorDelivery
            : null;

        const cardType = this.determineDeflectorCardType(modifier, substance, delivery);
        this.deflectorCard = new CardState(this.deflectorCardId, cardType, this.deflectorCard.modifiers);
        this.scienceScanDataChanged.invoke();
    }

    private determineDeflectorCardType(
        modifier: DeflectorEffectModifier | null | undefined,
        substance: DeflectorEffectSubstance | null | undefined,
        delivery: DeflectorEffectDelivery | null | undefined
    ): EnemyTargetedCardType {
        if (!modifier) {
            modifier = 'Modulated';
        }

        if (!substance) {
            substance = 'Graviton';
        }

        if (!delivery) {
            delivery = 'Field';
        }

        return `deflector${modifier}${substance}${delivery}`;
    }

    /** The deflector's own card, as well as those in its slots. */
    protected override getSlotCards(): CardState[] {
        return [this.deflectorCard, this.modifierSlotCard, this.substanceSlotCard, this.deliverySlotCard].filter(card => card !== null);
    }

    cleanupAfterEncounter() {
        this.deliverySlotCard = null;
        this.substanceSlotCard = null;
        this.modifierSlotCard = null;
        this.updateDeflectorCard();
        this.vulnerabilities.clear();
        this.showVulnerability();
        super.cleanupAfterEncounter();
    }
}
