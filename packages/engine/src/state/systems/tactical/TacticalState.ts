import { ArraySchema, MapSchema, type } from '@colyseus/schema';
import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { WeaponTrait } from 'common-data/features/cards/types/CardTrait';
import { CardType, WeaponSlotTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { getAspectSide, getSideAspect, SystemSide } from 'common-data/features/ships/types/SystemSide';
import { lockAccuracyPerLevel, lockFadeInterval } from 'common-data/features/ships/utils/lock';
import { getSparePowerDamage } from 'common-data/features/ships/utils/powerLevel';
import { FiringState } from 'common-data/features/space/types/FiringState';
import { TacticalSystemInfo, TacticalSystemSetupInfo, SubTargetInfo } from 'common-data/features/space/types/GameObjectInfo';
import { getFiringSolution } from 'common-data/features/space/utils/getFiringSolution';
import { getFiringState } from 'common-data/features/space/utils/getFiringState';
import { subTargetFacingArc, vulnerabilityFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import { getChargePerShot, getShotsLeft } from 'common-data/features/space/utils/weaponShots';
import { isWeaponTrait } from 'src/cards/applyWeaponTrait';
import { EngineCardDefinition, EngineWeaponSlotCardDefinition, EngineWeaponTargetCardDefinition } from 'src/cards/EngineCardDefinition';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { CardState } from 'src/state/CardState';
import { GameObject } from 'src/state/GameObject';
import { SensorGhost } from 'src/state/SensorGhost';
import { Ship } from 'src/state/Ship';
import { CrewSystemState } from '../CrewSystemState';
import { WeakPointState } from '../WeakPointState';
import { SubTargetState } from './SubTargetState';
import { TargetSubTargetsState } from './TargetSubTargetsState';
import { Volley, WeaponSlotState } from './WeaponSlotState';
import type { World } from 'src/state/World';

/** Game-time delay between each shot of a multi-shot weapon, or of a weapon firing everything it has in a volley, in ms. */
const extraShotDelay = 200;

/** What a weak point that a deflector made on a system is called: its sub-target's id is this, after the system's name. */
const weakPointId = 'weakPoint';

export class TacticalState extends CrewSystemState implements TacticalSystemInfo {
    constructor(setup: TacticalSystemSetupInfo, world: World, ship: Ship, scannedSystemIndex: number, initialPowerLevel: number, getCardId: () => number) {
        super(setup, 'tactical', world, ship, scannedSystemIndex, initialPowerLevel, getCardId);

        for (let i = 0; i < setup.numSlots; i++) {
            const slot = new WeaponSlotState(`slot${i + 1}`);
            slot.onDeactivated = (card, targetId) => this.weaponDeactivated(card, targetId);
            this.slots.push(slot);
        }
    }

    @type({ map: TargetSubTargetsState }) subTargetsByTarget = new MapSchema<TargetSubTargetsState>();
    @type([WeaponSlotState]) slots = new ArraySchema<WeaponSlotState>();

    /** The id of the ship that Lock is held against. Empty while there's no Lock. */
    @type('string') lockTargetId = '';

    /**
     * The id of the object that tactical's client is showing as its current target, which the crew's other screens mark with a reticle, and which cards that say "your target" act on. Empty if none.
     * On an AI ship, its tactical officer chooses it.
     * Chosen by the client (see `selectTarget`), so it's kept to what this ship can see: it's cleared if that object goes.
     */
    @type('string') selectedTargetId = '';

    /** The level of the `lock` effect on this system, which sets it (see `lockLevelChanged`). Held here too as tactical's own client can't see the system's effects. */
    @type('uint8') lockLevel = 0;

    /** When Lock next fades by a level. Null while there's no Lock. */
    private lockFadeTime: number | null = null;

    /** Whether weapons can't fire just now, as the Hold Fire card says (see `holdFire`). Synced so that tactical's client can say so. */
    @type('boolean') holdingFire = false;

    /** The game time until which the ship is hidden from hostile ships, unless it fires (see the Jam card), or 0 while it isn't. Synced so that tactical's client can say that firing would give it away. */
    @type('number') hiddenUntil = 0;

    /** The ship that was tactical's target when Hold Fire was played, which gets the Lock it gives once it ends. */
    private holdFireTargetId = '';

    /**
     * Percentage points that the way the helm is flying the ship adds to the chance of this ship's weapons hitting (negative if it takes away), as tactical's client can't see the helm's effects.
     * It's the same amount `determineAccuracy` uses.
     */
    @type('int16') helmAccuracy = 0;

    /** The id of the ship that this ship's weapons ignore the evasion of, as the helm is shadowing it from within its rear arc. Empty if there's none. */
    @type('string') helmEvasionIgnoredId = '';

    /** The level of the `attackRun` effect on this system: the power that the helm's Attack Run is adding to it. */
    @type('uint8') helmAttackRunPower = 0;

    /**
     * The ship whose side the helm is working (see the Work the Angle cards), while the ship is off that side, which side that is, and how much more accurate shots at systems on that side are.
     * Empty, and 0, while it isn't.
     */
    @type('string') helmWorkedSideTargetId = '';
    @type('string') helmWorkedSide: SystemSide | '' = '';
    @type('uint8') helmWorkedSideAccuracy = 0;

    /** The ship that every crew system can be aimed at, as the Called Shot card says (see `callShot`). Empty while there's none. Synced so that tactical's client can say that a shot is already called. */
    @type('string') calledShotTargetId = '';

    /** The ship that Paint Target is gaining Lock on, while its `paintingTarget` effect lasts. Empty when nothing is being painted. */
    private paintTargetId = '';

    /** How much more damage shots do to ships that aren't aiming at this one, in percent, which the `ambush` effect sets. */
    ambushDamageIncrease = 0;

    /** The percentage points of accuracy that the `sustainedFire` effect is giving every weapon (see `sustainedFireChanged`). */
    private sustainedAccuracy = 0;

    /** The systems that science has identified on each ship, which can be aimed at (see `setSystemSubTargets`). */
    private readonly identifiedSystems = new Map<string, ShipSystem[]>();

    /**
     * Record which object tactical's client is showing as its target. An empty id clears it.
     * Returns false, leaving it as it was, for anything that isn't an object this ship knows of, or is the ship itself.
     */
    selectTarget(targetId: string): boolean {
        if (targetId === '') {
            this.setSelectedTarget('');
            return true;
        }

        if (typeof targetId !== 'string' || targetId === this.getShip().id || !this.resolveTarget(targetId)) {
            return false;
        }

        this.setSelectedTarget(targetId);
        return true;
    }

    private setSelectedTarget(targetId: string) {
        if (targetId === this.selectedTargetId) {
            return;
        }

        this.selectedTargetId = targetId;
        // Scans show what's being aimed at.
        this.scienceScanDataChanged.invoke();
    }

    update(currentTime: number) {
        if (this.selectedTargetId !== '' && !this.resolveTarget(this.selectedTargetId)) {
            this.setSelectedTarget('');
        }

        this.updateHelmInfluence();
        this.updateAim(currentTime);

        for (const slot of this.slots) {
            const { card: slotCard, charge } = slot;
            if (slot.update(currentTime) && slotCard) {
                this.discardSlotCard(slotCard);
            } else if (slotCard && slot.isActive && !this.canStayActive(slot, slotCard)) {
                slot.clear();
                this.discardSlotCard(slotCard);
            }

            // Scans show each weapon, and its charge.
            if (slot.card !== slotCard || slot.charge !== charge) {
                this.scienceScanDataChanged.invoke();
            }
        }

        this.updateLock(currentTime);

        // Read each time, as other cards can change how long any effect lasts.
        this.hiddenUntil = this.getShip().scienceState.jammingEndTime;
    }

    /**
     * See through the shots that cumbersome weapons are holding their aim for: each is fired once it has been aimed for long enough, or straight away if the helm starts holding the ship steady.
     * It's called off, keeping its charge, as soon as it couldn't be fired: such as if the target leaves the weapon's firing arc or range, or what it's aimed at on the target can no longer be hit.
     * So is a shot at a ship that was hostile, if it stands down.
     */
    private updateAim(currentTime: number) {
        for (const slot of this.slots) {
            const { aim, aimedShot, card } = slot;
            if (!aim || !aimedShot || !card) {
                continue;
            }

            const target = this.resolveTarget(aimedShot.targetId);
            const subTarget = aimedShot.subTargetId === null ? undefined : this.findSubTarget(aimedShot.targetId, aimedShot.subTargetId);
            const canStillFire = target && (aimedShot.subTargetId === null || subTarget) && !this.holdingFire && this.health > 0
                && (!aimedShot.wasHostile || this.isHostile(target))
                && this.getSlotFiringState(slot, target, subTarget, aimedShot.volley !== null) === FiringState.CanFire;

            if (!canStillFire) {
                slot.stopAiming();
            } else if (currentTime >= aim.endTime || !this.hasToAim(slot)) {
                slot.stopAiming();
                if (aimedShot.volley) {
                    this.fireAllShots(slot, target, aimedShot.volley);
                } else {
                    this.fireSlot(slot, card.type as WeaponSlotTargetedCardType, target, subTarget);
                }
                this.scienceScanDataChanged.invoke();
            }
        }
    }

    /** Whether the weapon in a slot has to hold its aim before it shoots: a cumbersome one does, unless the helm is holding the ship steady. */
    private hasToAim(slot: WeaponSlotState): boolean {
        return !!slot.card?.hasTrait('cumbersome') && !this.getShip().helmState.hasEffect('holdingSteady');
    }

    private isHostile(target: GameObject): boolean {
        return this.getWorld().factionRegistry.areHostile(this.getShip(), target);
    }

    /** Whether something is within a weapon's firing arc and range. Its charge doesn't matter, so it's taken to have enough. */
    private isInReach(slot: WeaponSlotState, object: GameObject): boolean {
        const parameters = slot.getParameters();
        const solution = getFiringSolution(this.getShip().motion, object.motion, this.getWorld().currentTime);
        return getFiringState(solution, true, getChargePerShot(parameters), parameters) === FiringState.CanFire;
    }

    /** Record what the helm is doing to this ship's weapons and power, for tactical's client to show. */
    private updateHelmInfluence() {
        const ship = this.getShip();
        const { helmState } = ship;
        this.helmAccuracy = helmState.weaponAccuracyModifier;
        this.helmAttackRunPower = this.getEffectLevel('attackRun');

        const shadowed = helmState.shadowTargetId ? this.getWorld().objects.get(helmState.shadowTargetId) : undefined;
        this.helmEvasionIgnoredId = shadowed && helmState.isShadowingFromBehind(shadowed) ? shadowed.id : '';

        const angled = helmState.angleTargetId ? this.getWorld().objects.get(helmState.angleTargetId) : undefined;
        const workedSide = angled ? helmState.getWorkedSide(angled) : null;
        this.helmWorkedSideTargetId = angled && workedSide ? angled.id : '';
        this.helmWorkedSide = workedSide ?? '';
        this.helmWorkedSideAccuracy = workedSide ? helmState.angleAccuracy : 0;
    }

    /** Have this ship's weapons lose their aim on a ship: any Lock held against it is dropped, and any shot that a cumbersome weapon is holding its aim on it for is called off, keeping its charge. */
    loseAimOn(targetId: string) {
        if (this.lockTargetId === targetId) {
            this.dropLock();
        }

        for (const slot of this.slots) {
            if (slot.aimedShot?.targetId === targetId) {
                slot.stopAiming();
            }
        }
    }

    /**
     * Whether an active weapon can stay active: its target must still be known to this ship and within the weapon's range,
     * and the weapon's card mustn't say its hold is lost (see `holds`). It no longer needs to be in the firing arc.
     */
    private canStayActive(slot: WeaponSlotState, card: CardState): boolean {
        const target = this.resolveTarget(slot.activeTargetId);
        if (!target) {
            return false;
        }

        const { range } = getFiringSolution(this.getShip().motion, target.motion, this.getWorld().currentTime);
        if (range > slot.getParameter('maxRange')) {
            return false;
        }

        return getCardDefinition(card.type as WeaponSlotTargetedCardType).holds?.(this.getWorld(), this.getShip(), target) ?? true;
    }

    /**
     * Called as an active weapon stops being active, after its slot has been emptied: the weapon's card undoes what firing it started (see `release`).
     * Not if the other slot's weapon is the same, and still active on the same target, as that would undo its hold too.
     */
    private weaponDeactivated(card: CardState, targetId: string) {
        if (this.slots.some(slot => slot.isActive && slot.activeTargetId === targetId && slot.card?.type === card.type)) {
            return;
        }

        const world = this.getWorld();
        const target = world.objects.get(targetId) ?? null;
        getCardDefinition(card.type as WeaponSlotTargetedCardType).release?.(world, this.getShip(), target);
    }

    /** Whether something is a ship that Lock can be held against: any but this one. */
    private canLock(target: GameObject | null): target is Ship {
        return target instanceof Ship && target !== this.getShip();
    }

    /**
     * Raise Lock against a ship by the given number of levels, up to the `lock` effect's most. Locking a different ship drops any Lock held against the last one first.
     * Returns false if no Lock was gained: the target isn't another ship, or Lock on it is already as high as it goes.
     * There's nothing to lock onto in a sensor ghost: it vanishes, and any Lock on a ship is kept.
     */
    addLock(target: GameObject | null, levels: number): boolean {
        if (target instanceof SensorGhost) {
            this.exposeGhost(target);
            return true;
        }

        if (!this.canLock(target) || levels <= 0) {
            return false;
        }

        if (this.lockTargetId !== target.id) {
            this.dropLock();
        }

        const previousLevel = this.lockLevel;
        this.adjustEffectLevel('lock', levels);

        if (this.lockLevel <= previousLevel) {
            return false;
        }

        this.lockTargetId = target.id;
        // Gaining Lock starts its time over.
        this.lockFadeTime = this.getWorld().currentTime + lockFadeInterval;
        return true;
    }

    /**
     * Start painting a ship (see the Paint Target card): while the `paintingTarget` effect lasts, each time it ticks, Lock on it goes up a level
     * if it's within the arc and range of a weapon in a slot just then, loaded or not.
     * Painting another ship stops painting the last one. Returns false for a target that isn't another ship.
     */
    paintTarget(target: GameObject | null): boolean {
        if (!this.canLock(target)) {
            return false;
        }

        this.paintTargetId = target.id;
        this.addEffect('paintingTarget');
        return true;
    }

    /** Called by the `paintingTarget` effect each time it ticks: a level of Lock on the painted ship, if it's still in sight, and within the arc and range of a weapon. */
    paintTick(lockGain: number) {
        const target = this.resolveTarget(this.paintTargetId);
        if (target && this.slots.some(slot => slot.card && this.isInReach(slot, target))) {
            this.addLock(target, lockGain);
        }
    }

    /** Called by the `paintingTarget` effect as it ends. */
    paintEnded() {
        this.paintTargetId = '';
    }

    /** Lose all Lock, and the ship it was held against. */
    dropLock() {
        // Removing the effect clears the level and the target (see `lockLevelChanged`). This also covers there being no effect to remove.
        this.removeEffect('lock', 'early');
        this.lockLevelChanged(0);
    }

    /** Called by the `lock` effect whenever its level changes, to keep this system's Lock in step with it. With no levels left, the locked ship is forgotten. */
    lockLevelChanged(level: number) {
        this.lockLevel = level;

        if (level <= 0) {
            this.lockTargetId = '';
            this.lockFadeTime = null;
        }
    }

    /**
     * Lock is dropped once the locked ship is destroyed or out of sensor range, and fades a level each time `lockFadeInterval` passes without any being gained.
     * It doesn't fade while holding fire, as it couldn't be used, and that time doesn't count (see `holdFireChanged`).
     */
    private updateLock(currentTime: number) {
        if (this.lockLevel <= 0) {
            return;
        }

        if (!this.resolveTarget(this.lockTargetId)) {
            this.dropLock();
            return;
        }

        if (this.holdingFire) {
            return;
        }

        if (this.lockFadeTime === null) {
            this.lockFadeTime = currentTime + lockFadeInterval;
        } else if (currentTime >= this.lockFadeTime) {
            this.lockFadeTime += lockFadeInterval;
            this.adjustEffectLevel('lock', -1);
        }
    }

    /** Discard the weapon in a slot, before it's used up. Its charge and any modifier are lost. */
    ejectWeapon(slotId: string): boolean {
        const slotCard = this.resolveWeaponSlot(slotId)?.clear();
        if (!slotCard) {
            return false;
        }

        this.discardSlotCard(slotCard);
        this.scienceScanDataChanged.invoke();
        return true;
    }

    /** A weapon that's damaged in its slot comes out of it, losing its charge and any modifier, as if ejected. */
    protected override cardDamaged(card: CardState) {
        const slot = this.slots.find(candidate => candidate.card === card);
        if (slot) {
            this.ejectWeapon(slot.id);
        }
    }

    /** Put a card that has left a weapon slot back at the end of the deck. */
    private discardSlotCard(card: CardState) {
        this.cardPool.markUnslotted(card);
        this.putCardAway(card, -1, false);
    }

    override playCard(cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string): EngineCardDefinition | null {
        // If the card being played is one in a weapon slot, give that special handling.
        if (targetType === 'enemy') {
            for (const slot of this.slots) {
                if (cardId === slot.card?.id) {
                    return this.playWeapon(slot, cardType as WeaponSlotTargetedCardType, targetId);
                }
            }
        }

        return super.playCard(cardId, cardType, targetType, targetId);
    }

    override playWeaponSlotCard(cardDefinition: EngineWeaponSlotCardDefinition, card: CardState, targetId: string, parameters: CardParameters): boolean {
        const slot = this.resolveWeaponSlot(targetId);

        if (!slot) {
            console.warn('weapon slot not found: ' + targetId);
            return false;
        }

        if (slot.card) {
            console.log('weapon slot already occupied');
            return false;
        }

        if (!cardDefinition.load(this.getWorld(), this.getShip(), slot, parameters)) {
            console.log('card refused to load');
            return false;
        }

        slot.insertCard(card, this.getWorld().currentTime);
        slot.setSustainedAccuracy(this.sustainedAccuracy);
        this.cardPool.markSlotted(card);
        this.scienceScanDataChanged.invoke();

        return true;
    }

    protected playWeaponCard(cardDefinition: EngineWeaponTargetCardDefinition, card: CardState, cardType: CardType, targetId: string, parameters: CardParameters): boolean {
        const slot = this.resolveWeaponSlot(targetId);
        if (!slot) {
            console.warn('weapon slot not found: ' + targetId);
            return false;
        }

        if (!slot.card) {
            console.log('weapon slot is empty');
            return false;
        }

        // The card becomes the weapon's modifier, which it can only take one of, before it's given any charge, and an energised weapon none.
        if (!slot.canBeModified()) {
            console.log('weapon is already modified or charged, or is energised');
            return false;
        }

        if (!slot.canTakeModifier(cardDefinition)) {
            console.log('card doesn\'t go on this kind of weapon');
            return false;
        }

        if (!cardDefinition.prime(this.getWorld(), this.getShip(), slot, parameters)) {
            console.log('card refused to prime');
            return false;
        }

        slot.modified = true;
        slot.modifierCard = cardType;
        slot.modifierCardState = card;

        this.scienceScanDataChanged.invoke();
        return true;
    }

    /**
     * Spend a hand card to charge a weapon slot by the card's power cost, or by its `chargeValue` parameter if it has one.
     * Any card that could be played can be spent this way, apart from a priority one. Only its charge counts, not what it does when played, so a card that gives Lock gives none.
     */
    chargeWeaponSlot(cardId: number, slotId: string): boolean {
        const slot = this.resolveWeaponSlot(slotId);
        if (!slot?.canBeCharged()) {
            return false;
        }

        const found = this.findCardForCapacity(cardId);
        if (!found) {
            return false;
        }

        const chargeValue = found.card.getParameter('chargeValue') || found.cost;
        if (chargeValue <= 0) {
            return false;
        }

        slot.addCharge(chargeValue, this.getWorld().currentTime);
        this.handlePlayedCard(found.card, found.cardIndex, false);
        this.scienceScanDataChanged.invoke();
        return true;
    }

    /**
     * Fire the weapon in a slot at a target, or at a sub-target of it, if the id has one after a colon. Returns null if it can't fire.
     * A cumbersome weapon doesn't shoot yet, but starts holding its aim (see `updateAim`).
     */
    playWeapon(slot: WeaponSlotState, cardType: WeaponSlotTargetedCardType, targetId: string): EngineCardDefinition | null {
        if (slot.card?.type !== cardType) {
            console.error('card type mismatch');
            return null;
        }

        if (this.holdingFire) {
            console.warn('cannot fire: holding fire');
            return null;
        }

        // With every tactical card damaged, the system is out. A damaged weapon has already left its slot, so this is a double check, which also covers one that can't be damaged, such as an expendable copy.
        if (this.health <= 0) {
            console.warn('cannot fire: tactical is out');
            return null;
        }

        if (slot.isActive) {
            console.warn('cannot fire: weapon is already active');
            return null;
        }

        if (slot.isAiming) {
            console.warn('cannot fire: weapon is already aiming');
            return null;
        }

        const splitPos = targetId.indexOf(':');
        let targetObjectId: string;
        let vulnerabilityId: string | null;

        if (splitPos !== -1) {
            targetObjectId = targetId.substring(0, splitPos);
            vulnerabilityId = targetId.substring(splitPos + 1);
        } else {
            targetObjectId = targetId;
            vulnerabilityId = null;
        }

        const target = this.resolveTarget(targetObjectId);

        if (!target) {
            console.warn(`target not found: ${targetId}`);
            return null;
        }

        let subTarget: SubTargetInfo | undefined;
        if (vulnerabilityId !== null) {
            subTarget = this.findSubTarget(targetObjectId, vulnerabilityId);
            if (!subTarget) {
                console.warn(`sub-target not found for target: ${targetObjectId}, id: ${vulnerabilityId}`);
                return null;
            }
        }

        const firingState = this.getSlotFiringState(slot, target, subTarget);

        if (firingState !== FiringState.CanFire) {
            console.warn(`cannot fire: firingState=${firingState}`);
            return null;
        }

        if (this.hasToAim(slot)) {
            slot.startAiming({ targetId: target.id, subTargetId: vulnerabilityId, wasHostile: this.isHostile(target), volley: null }, this.getWorld().currentTime);
            return getCardDefinition(cardType);
        }

        const cardDef = this.fireSlot(slot, cardType, target, subTarget);

        this.scienceScanDataChanged.invoke();
        return cardDef;
    }

    /** Something on a target that this ship can aim at, by its id. */
    private findSubTarget(targetId: string, subTargetId: string): SubTargetInfo | undefined {
        return this.subTargetsByTarget.get(targetId)?.subTargets.find(subTarget => subTarget.id === subTargetId);
    }

    /**
     * Fire every weapon that can fire at the locked ship, at once: each fires every shot it has charge for, one after another, and is used up.
     * They needn't have been fully charged, as long as they have charge for a shot: one without is left to go on charging.
     * For each level of Lock, every shot does the given percentage more damage, and shields absorb the given percentage less of it. They get Lock's accuracy too. All Lock is then spent.
     * That's on top of what a weapon with Focus Fire gets from the same Lock (see `getLockDamageBonus`).
     * A cumbersome weapon has to hold its aim first, and then does the same, with the Lock there was now. If it's aiming at that ship already, it doesn't start over.
     * Returns how many weapons fired, or began to aim: if none could, nothing happens, and Lock is kept.
     * A weapon that stays active once fired (see `WeaponSlotState.staysActive`) holds its target rather than shooting it, so it isn't part of the volley.
     */
    fireVolley(damagePercentPerLockLevel: number, shieldBypassPercentPerLockLevel = 0): number {
        const target = this.lockLevel > 0 ? this.resolveTarget(this.lockTargetId) : null;
        if (!target || this.health <= 0 || this.holdingFire) {
            return 0;
        }

        const volley = { lockLevel: this.lockLevel, damagePercentPerLockLevel, shieldBypassPercentPerLockLevel };
        const aimedShot = { targetId: target.id, subTargetId: null, wasHostile: this.isHostile(target), volley };
        // One that's aiming at another ship is left to it.
        const ready = this.slots.filter(slot => slot.card && !slot.staysActive && (slot.aimedShot?.targetId ?? target.id) === target.id && this.getSlotFiringState(slot, target, undefined, true) === FiringState.CanFire);

        for (const slot of ready) {
            if (slot.aimedShot) {
                slot.aimedShot = aimedShot;
            } else if (this.hasToAim(slot)) {
                slot.startAiming(aimedShot, this.getWorld().currentTime);
            } else {
                this.fireAllShots(slot, target, volley);
            }
        }

        if (ready.length > 0) {
            // Only now, so that every weapon had the Lock's accuracy.
            this.dropLock();
            this.scienceScanDataChanged.invoke();
        }

        return ready.length;
    }

    /** Fire every shot the weapon in a slot has charge for at a target, one after another, as part of an Alpha Strike, using it up. */
    private fireAllShots(slot: WeaponSlotState, target: GameObject, volley: Volley) {
        const slotCard = slot.card!;
        const cardsToDamage = getCardsDamagedByFiring(slot);
        const shots = getShotsLeft(slot.charge, slot.getParameters());

        let delay = 0;
        for (let shot = 0; shot < shots; shot++) {
            // What it does is worked out for each shot, as something may only change the first one's damage.
            delay += this.launchShot(slot, slotCard.type as WeaponSlotTargetedCardType, target, undefined, delay, volley);
        }

        slot.charge = 0;
        this.finishFiring(slotCard, slot.useUp(), cardsToDamage);
    }

    /** Whether the weapon in a slot can fire at a target. If it can be part-charged, as for an Alpha Strike, it only needs charge for a shot. */
    private getSlotFiringState(slot: WeaponSlotState, target: GameObject, subTarget: SubTargetInfo | undefined, canBePartCharged = false): FiringState {
        const firingSolution = getFiringSolution(this.getShip().motion, target.motion, this.getWorld().currentTime);
        return getFiringState(firingSolution, slot.isLoaded || canBePartCharged, slot.charge, slot.getParameters(), subTarget);
    }

    /** Fire one shot from the weapon in a slot at a target, without checking whether it can, using up one shot's charge. */
    private fireSlot(slot: WeaponSlotState, cardType: WeaponSlotTargetedCardType, target: GameObject, subTarget: SubTargetInfo | undefined): EngineWeaponSlotCardDefinition {
        const slotCard = slot.card!;
        const { currentTime } = this.getWorld();
        const cardsToDamage = getCardsDamagedByFiring(slot);

        this.launchShot(slot, cardType, target, subTarget, 0);

        let usedUp = false;
        if (slot.staysActive) {
            // A weapon with a drain doesn't spend a use's charge: it stays active on its target, draining its charge, until it's ended.
            slot.activate(target.id, currentTime);
        } else {
            usedUp = slot.afterFiring(currentTime);
        }

        this.finishFiring(slotCard, usedUp, cardsToDamage);
        return getCardDefinition(cardType);
    }

    /** Deal with a weapon's card once it has fired: it's discarded if it was used up, and any cards that firing it damages are damaged, wherever they've got to since they were played. */
    private finishFiring(slotCard: CardState, usedUp: boolean, cardsToDamage: readonly (CardState | null)[]) {
        if (usedUp) {
            this.discardSlotCard(slotCard);
        }

        // One that's still in its slot comes out of it.
        if (cardsToDamage.length > 0) {
            this.damageSpecificCards(card => cardsToDamage.includes(card));
        }
    }

    /**
     * Launch one shot from the weapon in a slot, or one spread, if it has a few at once (its `extraShots`), after the given delay in ms. This doesn't touch its charge.
     * What the shot does, and how accurate it is, are settled now. One that's part of an Alpha Strike gets its bonus. Returns how long the shot takes to fire, in ms.
     */
    private launchShot(slot: WeaponSlotState, cardType: WeaponSlotTargetedCardType, target: GameObject, subTarget: SubTargetInfo | undefined, delay: number, volley?: Volley): number {
        const cardDef = getCardDefinition(cardType) as EngineWeaponSlotCardDefinition;
        const world = this.getWorld();
        const ship = this.getShip();
        const { currentTime } = world;
        // An Alpha Strike's shots get the Lock it was played with, which has been spent by the time a cumbersome weapon shoots.
        const lockLevel = volley?.lockLevel ?? this.getLockOn(target);
        // Every shot lands on the system aimed at, if there is one.
        const targetSystem = subTarget?.system ?? null;

        const hackSeconds = this.getAimedHackSeconds(slot, target, targetSystem);
        const slotParameters = slot.getParameters();
        const parameters: CardParameters = {
            ...slotParameters,
            // Power counts as it is now, not as it was when the weapon was slotted or charged.
            damage: slot.getParameter('damage') + getSparePowerDamage(this.powerLevel, slotParameters) + this.getLockDamageBonus(slot, lockLevel, volley?.damagePercentPerLockLevel) + this.getAimedDamageBonus(slot, target, targetSystem) + this.getAmbushDamageBonus(slot, target),
            hackSeconds,
            shieldBypassPercent: volley ? lockLevel * volley.shieldBypassPercentPerLockLevel : 0,
            // Whether the shot gets the weak point's bonus is settled when it lands, as only the first to hit does.
            atWeakPoint: subTarget && subTarget.id === `${subTarget.system}:${weakPointId}` ? 1 : 0,
        };

        const accuracy = this.determineAccuracy(target, subTarget, parameters['accuracy'] ?? 0, lockLevel);
        const weaponTraits = this.getWeaponTraits(cardDef, slot.card);

        if (hackSeconds > 0 && !weaponTraits.includes('hacking')) {
            weaponTraits.push('hacking');
        }

        // A shot at a sensor ghost is used up like any other, but passes through, and the ghost vanishes: there's nothing there to hurt, hold or lock onto.
        const ghost = target instanceof SensorGhost ? target : null;
        const shots = ghost ? 1 : 1 + Math.max(0, Math.floor(parameters['extraShots'] ?? 0));

        if (ghost) {
            world.broadcastWeaponEffect({
                type: 'shot',
                weapon: cardType,
                sourceId: ship.id,
                targetId: ghost.id,
                targetPosition: ghost.getPosition(currentTime),
                missed: true,
                startTime: currentTime,
            });
            this.exposeGhost(ghost);
        } else {
            for (let i = 0; i < shots; i++) {
                const shotDelay = delay + i * extraShotDelay;
                if (shotDelay > 0) {
                    world.setTimeout(() => {
                        // The ship may have been destroyed, or left, partway through. Its id could be another's by now.
                        if (world.objects.get(ship.id) === ship) {
                            cardDef.fire(world, ship, target, parameters, accuracy, weaponTraits, targetSystem);
                        }
                    }, shotDelay);
                } else {
                    cardDef.fire(world, ship, target, parameters, accuracy, weaponTraits, targetSystem);
                }
            }
        }

        // Shooting gives away where it came from.
        ship.scienceState.endJam();

        // Anything that only lasted until this shot has done its work.
        slot.endNextShot();
        this.sustainFire(slot);

        // A called shot is used up by the next shot at the ship.
        if (target.id === this.calledShotTargetId) {
            this.removeEffect('calledShot', 'early');
        }

        return shots * extraShotDelay;
    }

    /**
     * The extra damage a weapon does with a shot at a ship, with the given levels of Lock on it: for each, the percentage in its `damagePercentPerLock` parameter (see the Focus Fire card),
     * plus any more given. This doesn't spend the Lock.
     */
    private getLockDamageBonus(slot: WeaponSlotState, lockLevel: number, extraPercentPerLevel = 0): number {
        const percent = lockLevel * (slot.getParameter('damagePercentPerLock') + extraPercentPerLevel);
        return Math.round(slot.getParameter('damage') * percent / 100);
    }

    /** The extra damage a shot does to a ship that isn't aiming at this one, while this ship is ambushing (see the Ambush card). */
    private getAmbushDamageBonus(slot: WeaponSlotState, target: GameObject): number {
        return target instanceof Ship && target.tacticalState.selectedTargetId !== this.getShip().id
            ? Math.round(slot.getParameter('damage') * this.ambushDamageIncrease / 100)
            : 0;
    }

    /**
     * Start the `sustainedFire` effect, for a shot from a weapon with a `sustainsFire` parameter.
     * Once it has started, a shot from any weapon starts its time over, for as long as it lasts.
     */
    private sustainFire(slot: WeaponSlotState) {
        // One that holds its target isn't shooting at it.
        if (slot.staysActive || !(slot.getParameter('sustainsFire') > 0 || this.hasEffect('sustainedFire'))) {
            return;
        }

        // Adding an effect that's already there only starts its time over.
        this.linkedEngineerSystemTile.addEffect('sustainedFire');
    }

    /** Called by the `sustainedFire` effect as it starts and ends, with the accuracy it now gives every weapon. It goes on the weapons themselves, so tactical sees it on them. */
    sustainedFireChanged(accuracy: number) {
        this.sustainedAccuracy = accuracy;
        for (const slot of this.slots) {
            slot.setSustainedAccuracy(accuracy);
        }
    }

    /**
     * The extra damage a weapon with a `damagePerNegativeEffect` parameter does to a ship's system it's aimed at: that much for each negative effect on the system.
     * A shot that isn't aimed gets none, as the system it will land on isn't known until it does.
     */
    private getAimedDamageBonus(slot: WeaponSlotState, target: GameObject, targetSystem: ShipSystem | null): number {
        const damagePerEffect = slot.getParameter('damagePerNegativeEffect');
        return damagePerEffect ? countNegativeEffects(target, targetSystem) * damagePerEffect : 0;
    }

    /**
     * How many seconds a weapon with a `hackSecondsPerNegativeEffect` parameter hacks a ship's system it's aimed at for: that many for each negative effect on the system.
     * A shot that isn't aimed never does, as the system it will land on isn't known until it does.
     */
    private getAimedHackSeconds(slot: WeaponSlotState, target: GameObject, targetSystem: ShipSystem | null): number {
        const secondsPerEffect = slot.getParameter('hackSecondsPerNegativeEffect');
        return secondsPerEffect ? countNegativeEffects(target, targetSystem) * secondsPerEffect : 0;
    }

    /** How many levels of Lock are held against something. */
    private getLockOn(target: GameObject): number {
        return target.id === this.lockTargetId ? this.lockLevel : 0;
    }

    private determineAccuracy(target: GameObject, subTarget: SubTargetInfo | undefined, weaponAccuracy: number, lockLevel = this.getLockOn(target)) {
        // The way this ship is being flown can steady its weapons, or throw them off.
        let accuracy = 100 + weaponAccuracy + this.getShip().helmState.weaponAccuracyModifier;

        if (target instanceof Ship) {
            // Adjust accuracy based on the target's evasion, if applicable.
            // That doesn't count if this ship is shadowing it from within its rear arc.
            if (!this.getShip().helmState.isShadowingFromBehind(target)) {
                accuracy -= target.helmState.evasion;
            }

            if (subTarget?.system) {
                // Adjust accuracy based on the sub-targeted system, if applicable.
                const targetSystem = target.getSystem(subTarget.system);
                accuracy += targetSystem.chanceToHitPercentageModifier;

                // Shots at whatever is on the side of the target that the helm is working are more accurate, while the ship is off that side.
                // That's the side the sub-target is on, which for a vulnerability needn't be the side its system is on.
                const { helmState } = this.getShip();
                if (typeof subTarget.aspect === 'number' && helmState.getWorkedSide(target) === getAspectSide(subTarget.aspect)) {
                    accuracy += helmState.angleAccuracy;
                }
            }
        }

        // Every level of Lock held against the target makes each shot at it more accurate.
        accuracy += lockLevel * lockAccuracyPerLevel;

        // Clamp accuracy to [0, 100] range.
        accuracy = Math.max(0, Math.min(100, accuracy));
        return accuracy;
    }

    private getWeaponTraits(cardDef: EngineWeaponSlotCardDefinition, card: CardState | null): WeaponTrait[] {
        const traits = new Set<WeaponTrait>();
        if (cardDef.traits) {
            for (const trait of cardDef.traits) {
                if (isWeaponTrait(trait)) {
                    traits.add(trait);
                }
            }
        }

        for (const trait of card?.extraTraits.keys() ?? []) {
            if (isWeaponTrait(trait)) {
                traits.add(trait);
            }
        }

        return Array.from(traits);
    }

    private resolveWeaponSlot(slotId: string): WeaponSlotState | null {
        for (const slot of this.slots) {
            if (slot.id === slotId) {
                return slot;
            }
        }
        return null;
    }

    /**
     * Called by ScienceState when it identifies systems on a target ship.
     * Syncs one system sub-target per identified ShipSystem in subTargetsByTarget.
     */
    setSystemSubTargets(targetId: string, systems: ShipSystem[]): void {
        this.identifiedSystems.set(targetId, [...systems]);
        this.applySystemSubTargets(targetId);
    }

    /** Called once a ship has left the game, as its id will be used again. */
    forgetShip(targetId: string): void {
        this.identifiedSystems.delete(targetId);
        this.subTargetsByTarget.delete(targetId);
    }

    /**
     * Stop weapons firing until the `holdingFire` effect ends, when Lock is gained on the given ship.
     * Returns false for a target that isn't another ship, or if weapons are being held already.
     */
    holdFire(target: GameObject | null): boolean {
        if (this.holdingFire || !this.canLock(target)) {
            return false;
        }

        this.holdFireTargetId = target.id;
        this.addEffect('holdingFire');
        return true;
    }

    /** Called by the `holdingFire` effect as it starts and ends. If it ran its course, the ship it was played on gains Lock, as long as it's still in sight. */
    holdFireChanged(holding: boolean, ranItsCourse = false, lockGain = 0) {
        this.holdingFire = holding;
        if (holding) {
            return;
        }

        // Lock didn't fade in the meantime, so any there is starts its time over.
        if (this.lockLevel > 0) {
            this.lockFadeTime = this.getWorld().currentTime + lockFadeInterval;
        }

        const target = ranItsCourse ? this.resolveTarget(this.holdFireTargetId) : null;
        this.holdFireTargetId = '';
        if (target) {
            this.addLock(target, lockGain);
        }
    }

    /**
     * Spend levels of Lock to let every crew system of the locked ship be aimed at, from any side of it, until the `calledShot` effect ends: it's used up by the next shot at that ship, or runs out.
     * Returns false if there isn't that much Lock, or a called shot is set up already.
     */
    callShot(lockCost: number): boolean {
        if (this.hasEffect('calledShot') || this.lockLevel < lockCost || !this.resolveTarget(this.lockTargetId)) {
            return false;
        }

        const targetId = this.lockTargetId;
        this.adjustEffectLevel('lock', -lockCost);
        this.calledShotTargetId = targetId;
        this.addEffect('calledShot');
        this.applySystemSubTargets(targetId);
        return true;
    }

    /** Called by the `calledShot` effect as it ends: only the systems that science has identified can be aimed at again. */
    calledShotEnded() {
        const targetId = this.calledShotTargetId;
        this.calledShotTargetId = '';
        if (targetId) {
            this.applySystemSubTargets(targetId);
        }
    }

    /**
     * Let a vulnerability of the given system on the target ship be aimed at, until it's removed (see `removeVulnerability`), whether or not that system has been identified.
     * It's on the side of the ship given, or its system's side if none is, and can only be hit from off that side (see `vulnerabilityFacingArc`).
     * Returns false, adding nothing, for a target that isn't a ship this one knows of, or a vulnerability that's there already.
     */
    addVulnerability(targetId: string, system: ShipSystem, vulnerabilityId: string, side?: SystemSide): boolean {
        const target = this.resolveTarget(targetId);
        if (!(target instanceof Ship)) {
            return false;
        }

        const entry = this.getSubTargetsEntry(targetId);
        const id = `${system}:${vulnerabilityId}`;
        if (entry.subTargets.some(subTarget => subTarget.id === id)) {
            return false;
        }

        const onSide = side ?? target.getSystem(system).side;
        entry.subTargets.push(new SubTargetState(id, system, onSide ? getSideAspect(onSide) : null, vulnerabilityFacingArc));
        return true;
    }

    /** Stop a vulnerability that `addVulnerability` added being aimed at. Returns false if it isn't there. */
    removeVulnerability(targetId: string, system: ShipSystem, vulnerabilityId: string): boolean {
        const subTargets = this.subTargetsByTarget.get(targetId)?.subTargets;
        const index = subTargets?.findIndex(subTarget => subTarget.id === `${system}:${vulnerabilityId}`) ?? -1;
        if (!subTargets || index === -1) {
            return false;
        }

        subTargets.splice(index, 1);
        return true;
    }

    /**
     * Have what can be aimed at match the weak point on a system of the target ship, whoever's deflector made it: a vulnerability on its system's side,
     * which can be seen as it forms, but not fired at until it opens. Does nothing for a target that this ship doesn't know of, unless it's to take away one that has gone.
     */
    showWeakPoint(target: Ship, system: ShipSystem) {
        const weakPoint = target.getWeakPoint(system);
        if (!weakPoint) {
            this.removeVulnerability(target.id, system, weakPointId);
            return;
        }

        this.addVulnerability(target.id, system, weakPointId);
        const subTarget = this.subTargetsByTarget.get(target.id)?.subTargets.find(({ id }) => id === `${system}:${weakPointId}`);
        if (subTarget) {
            subTarget.weakPoint = new WeakPointState(weakPoint);
        }
    }

    /** The sub-targets of the given ship, which are created if there aren't any yet. */
    private getSubTargetsEntry(targetId: string): TargetSubTargetsState {
        if (!this.subTargetsByTarget.has(targetId)) {
            this.subTargetsByTarget.set(targetId, new TargetSubTargetsState());
        }
        return this.subTargetsByTarget.get(targetId)!;
    }

    /**
     * Sync the system sub-targets of a ship with the systems that can be aimed at: those science has identified, or all the crew systems, while a called shot is set up on it.
     * A called shot can also hit them from the far side of the ship.
     * Vulnerabilities (with ids of 'system:vulnerabilityId') are left alone: they come and go by themselves.
     */
    private applySystemSubTargets(targetId: string): void {
        const isCalled = this.calledShotTargetId === targetId;
        const arc = isCalled ? Math.PI : subTargetFacingArc;
        const systems: ShipSystem[] = isCalled
            ? [...crewRoleNames]
            : this.identifiedSystems.get(targetId) ?? [];

        if (systems.length === 0 && !this.subTargetsByTarget.has(targetId)) {
            return;
        }
        const entry = this.getSubTargetsEntry(targetId);

        // Remove any system sub-targets no longer in the identified set, and have the rest be hit from where they can be now.
        for (let i = entry.subTargets.length - 1; i >= 0; i--) {
            const subTarget = entry.subTargets[i];
            if (subTarget.id.includes(':')) {
                continue;
            }

            if (systems.includes(subTarget.system)) {
                subTarget.arc = arc;
            } else {
                entry.subTargets.splice(i, 1);
            }
        }

        // Add newly identified systems, each on its own side of the ship, which decides where it can be hit from. (A sensor ghost has no sides.)
        // The ship may not be on sensors just now, such as if a torpedo identified the system as it hit, but its systems are still on the same sides.
        const target = this.getWorld().objects.get(targetId);
        for (const system of systems) {
            if (!entry.subTargets.some(st => st.id === system)) {
                const side = target instanceof Ship ? target.getSystem(system).side : null;
                entry.subTargets.push(new SubTargetState(system, system, side ? getSideAspect(side) : null, arc));
            }
        }
    }

    protected override getSlotCards(): CardState[] {
        return this.slots.map(slot => slot.card).filter(card => card !== null);
    }

    cleanupAfterEncounter() {
        for (const slot of this.slots) {
            slot.clear();
        }
        super.cleanupAfterEncounter();

        // Clearing the system's effects has already dropped any Lock: this covers a system with none to clear.
        this.lockLevelChanged(0);
        this.setSelectedTarget('');
        this.holdingFire = false;
        this.hiddenUntil = 0;
        this.holdFireTargetId = '';
        this.calledShotTargetId = '';
    }
}

/** How many negative effects are on the given system of a ship. None for anything that isn't a ship, or no system. */
function countNegativeEffects(target: GameObject, system: ShipSystem | null): number {
    return system && target instanceof Ship ? target.countNegativeEffects(system) : 0;
}

/** The cards that firing a weapon with a `damagedByFiring` parameter damages: its own, and its modifier's. None for any other weapon. */
function getCardsDamagedByFiring(slot: WeaponSlotState): (CardState | null)[] {
    return slot.getParameter('damagedByFiring') > 0 ? [slot.card, slot.modifierCardState] : [];
}
