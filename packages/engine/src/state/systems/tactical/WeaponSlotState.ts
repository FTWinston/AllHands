import { MapSchema, Schema, type } from '@colyseus/schema';
import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { WeaponModifierRules, weaponTakesModifier } from 'common-data/features/cards/utils/weaponTakesModifier';
import { cumbersomeAimTime } from 'common-data/features/cards/utils/weaponTraitStats';
import { WeaponSlotInfo } from 'common-data/features/space/types/GameObjectInfo';
import { getChargePerShot, getShotsLeft } from 'common-data/features/space/utils/weaponShots';
import { CardState } from 'src/state/CardState';
import { CooldownState } from 'src/state/CooldownState';

/** Minimum resolved values for specific weapon parameters. Parameters not listed here default to 0. */
const parameterMinimumValues: Readonly<Record<string, number>> = {
    damage: 1,
    accuracy: -100,
};

/** How long a weapon that has been fully charged takes to lose each point of charge, in ms. */
export const chargeDecayInterval = 30000;

/** What Alpha Strike gives the weapons it fires. */
export interface Volley {
    /** The levels of Lock it was played with, which it then spends. */
    lockLevel: number;
    /** How much more damage its shots do for each of those levels, in percent. */
    damagePercentPerLockLevel: number;
    /** How much less of its shots shields absorb for each of those levels, in percent. */
    shieldBypassPercentPerLockLevel: number;
}

/** The shot that a cumbersome weapon is holding its aim for. */
export interface AimedShot {
    targetId: string;
    /** The id of the sub-target it's aimed at, or null for the target as a whole. */
    subTargetId: string | null;
    /** Whether the target was hostile when the weapon was fired: if so, the shot is called off if it stops being. Anything else was shot at on purpose. */
    wasHostile: boolean;
    /** Set if it's part of an Alpha Strike, so fires every shot the weapon has charge for, even if it was never fully charged. */
    volley: Volley | null;
}

export class WeaponSlotState extends Schema implements WeaponSlotInfo {
    constructor(id: string) {
        super();

        this.id = id;
    }

    @type('string') readonly id: string;
    @type(CardState) card: CardState | null = null;
    @type({ map: 'number' }) readonly modifiers = new MapSchema<number>();
    @type('number') charge = 0;
    /** Whether the weapon has been given a modifier, or has been recharged, when it's too late for one. Either way, it now only takes charge. */
    @type('boolean') modified = false;
    /** The modifier card played onto this weapon. Not synced to tactical, as only science scans show it. */
    modifierCard: CardType | null = null;
    /** That modifier card itself, which has gone back to the deck, and may since have been drawn again. Not synced. */
    modifierCardState: CardState | null = null;
    @type('boolean') hasBeenFullyCharged = false;
    @type('number') expendedCharge = 0;
    @type(CooldownState) decay: CooldownState | null = null;
    decayDuration = 0;
    /** How often an autocharging weapon gains a point of charge by itself, until it's fully charged, or 0 if it doesn't (see `startAutocharging`). */
    private autochargeInterval = 0;
    /** When an autocharging weapon next gains a point of charge, once it has started. */
    private autochargeDue: number | null = null;
    /** Whether a weapon with the `rechargeable` trait has been recharged, which only happens once. */
    private recharged = false;
    /** The id of the target the weapon is active on, if it stays active once fired (see `staysActive`). Empty while it isn't active. */
    @type('string') activeTargetId = '';
    /** How long until a cumbersome weapon that has been fired shoots, while it holds its aim. Null while it isn't aiming. The tactical system, which has the ships, sees it through. */
    @type(CooldownState) aim: CooldownState | null = null;
    /** What it's aiming at. Null while it isn't aiming. Not synced. */
    aimedShot: AimedShot | null = null;

    /**
     * Called as an active weapon stops being active, for whatever reason, with its card and the id of the target it was active on.
     * The slot has already been emptied by then. Not synced: the tactical system that holds the slot sets it.
     */
    onDeactivated: ((card: CardState, targetId: string) => void) | null = null;

    /** Whether the weapon has been loaded, so can fire as long as it has charge for a shot: once it has been fully charged, or before that if it has a hair trigger. */
    get isLoaded(): boolean {
        return this.hasBeenFullyCharged || !!this.card?.hasTrait('hairTrigger');
    }

    /** Whether the weapon in this slot has been fired, and is still active on its target. */
    get isActive(): boolean {
        return this.activeTargetId !== '';
    }

    /** Whether the weapon in this slot is a cumbersome one that has been fired, and is holding its aim before it shoots. */
    get isAiming(): boolean {
        return this.aim !== null;
    }

    /** Have a cumbersome weapon that's being fired start holding its aim. */
    startAiming(shot: AimedShot, currentTime: number) {
        this.aimedShot = shot;
        this.aim = new CooldownState(currentTime, currentTime + cumbersomeAimTime);
    }

    /** Have the weapon stop aiming, whether or not it's about to shoot. This doesn't touch its charge. */
    stopAiming() {
        this.aimedShot = null;
        this.aim = null;
    }

    /**
     * Whether the weapon stays active on its target once fired, rather than spending a use's charge: one with a `drainPerSecond` parameter,
     * which it then loses that much charge each second, until it runs out.
     */
    get staysActive(): boolean {
        return this.getParameter('drainPerSecond') > 0;
    }

    getParameters(): CardParameters {
        if (!this.card) {
            return { cost: 0 };
        }

        // A copy, as with nothing modifying them, these are the card definition's own.
        const resolved = { ...this.card.getParameters(this.modifiers) };

        for (const [key, value] of Object.entries(resolved)) {
            const min = parameterMinimumValues[key] ?? 0;
            if (value === undefined || value < min) {
                (resolved as Record<string, number>)[key] = min;
            }
        }

        return resolved;
    }

    getParameter(parameter: string): number {
        if (!this.card) {
            return 0;
        }

        const value = this.card.getParameter(parameter) + (this.modifiers.get(parameter) || 0);
        const min = parameterMinimumValues[parameter] ?? 0;
        return Math.max(min, value);
    }

    adjustParameter(parameter: string, adjustment: number) {
        const current = this.modifiers.get(parameter) || 0;
        this.modifiers.set(parameter, current + adjustment);
    }

    /** The part of the weapon's accuracy that comes from the tactical system's sustained fire (see `setSustainedAccuracy`). */
    private sustainedAccuracy = 0;

    /** Set how much accuracy the tactical system's sustained fire gives the weapon, in place of what it gave before. An empty slot, or a weapon that holds its target rather than shooting it, gets none. */
    setSustainedAccuracy(accuracy: number) {
        if (!this.card || this.staysActive || accuracy === this.sustainedAccuracy) {
            return;
        }

        this.adjustParameter('accuracy', accuracy - this.sustainedAccuracy);
        this.sustainedAccuracy = accuracy;
    }

    /** What has been added to each parameter for the next shot only (see `adjustParameterForNextShot`). */
    private readonly nextShotAdjustments = new Map<string, number>();

    /** Adjust a parameter until the weapon's next shot is fired (see `endNextShot`). */
    adjustParameterForNextShot(parameter: string, adjustment: number) {
        this.adjustParameter(parameter, adjustment);
        this.nextShotAdjustments.set(parameter, (this.nextShotAdjustments.get(parameter) ?? 0) + adjustment);
    }

    /** Called as a shot is fired: takes back what was added for the next shot only. */
    endNextShot() {
        for (const [parameter, adjustment] of this.nextShotAdjustments) {
            this.adjustParameter(parameter, -adjustment);
        }
        this.nextShotAdjustments.clear();
    }

    /** Put a weapon card into this empty slot. An `energised` weapon comes in fully charged, so its charge starts to decay straight away. */
    insertCard(card: CardState, currentTime: number) {
        this.card = card;

        if (card.hasTrait('energised')) {
            this.receiveCharge(this.getParameter('totalCharge'), currentTime);
        }
    }

    /**
     * Whether a modifier card can be played on this weapon: it needs one loaded, without a modifier yet, and not yet given any charge,
     * so its modifier is chosen before it's charged. An `energised` weapon comes in charged, so never takes one.
     */
    canBeModified(): boolean {
        return !!this.card && !this.modified && this.charge === 0 && !this.hasBeenFullyCharged && !this.card.hasTrait('energised');
    }

    /** Whether this modifier card can be played on this weapon: the weapon can take one (see `canBeModified`), and it's a kind of weapon that this one goes on. */
    canTakeModifier(modifier: WeaponModifierRules): boolean {
        const { card } = this;
        return !!card && this.canBeModified() && weaponTakesModifier(modifier, { hasTrait: trait => card.hasTrait(trait), parameters: this.getParameters() });
    }

    /** Have the weapon gain a point of charge each interval, by itself, until it's fully charged. */
    startAutocharging(interval: number, currentTime: number) {
        this.autochargeInterval = interval;
        this.autochargeDue = currentTime + interval;
    }

    /** Until first full charge a weapon takes charge freely. After that, only an `energised` weapon can be charged, as many times as there's room, even while active. */
    canBeCharged(): boolean {
        if (!this.card || this.charge >= this.getParameter('totalCharge')) {
            return false;
        }

        return !this.hasBeenFullyCharged || this.card.hasTrait('energised');
    }

    /** Add charge (up to the weapon's total charge). Decay starts once the weapon is first fully charged. */
    addCharge(amount: number, currentTime: number) {
        if (!this.card) {
            return;
        }

        this.receiveCharge(amount, currentTime);
    }

    /**
     * Take in charge from another weapon or a modifier (up to the weapon's total charge), and return how much of it fitted.
     * Unlike charging with a card, this works on a weapon that has been fully charged, whether it's energised or not.
     */
    receiveCharge(amount: number, currentTime: number): number {
        if (!this.card) {
            return 0;
        }

        const totalCharge = this.getParameter('totalCharge');
        const received = Math.max(0, Math.min(amount, totalCharge - this.charge));
        this.charge += received;

        if (!this.hasBeenFullyCharged && this.charge >= totalCharge) {
            this.hasBeenFullyCharged = true;
            this.decayDuration = chargeDecayInterval;
            this.decay = new CooldownState(currentTime, currentTime + this.decayDuration);
        }

        return received;
    }

    /**
     * Consume one shot's charge & reset charge decay. Return true if the weapon was discarded for having no shots left.
     * A hair-trigger weapon fired before it's full goes on charging, but that shot's charge comes off its total, so it can't be charged again.
     */
    afterFiring(currentTime: number): boolean {
        const chargePerShot = getChargePerShot(this.getParameters());
        this.charge -= chargePerShot;

        if (!this.hasBeenFullyCharged) {
            this.expendedCharge += chargePerShot;
            this.adjustParameter('totalCharge', -chargePerShot);

            // With too little of its load left for another shot, it's used up.
            const totalCharge = this.getParameter('totalCharge');
            if (totalCharge < chargePerShot) {
                return this.useUp();
            }

            if (this.charge < totalCharge) {
                return false;
            }

            this.hasBeenFullyCharged = true;
            this.decayDuration = chargeDecayInterval;
        }

        if (this.discardIfEmpty()) {
            return true;
        }

        // Unless it has been recharged, and is charging again.
        if (this.hasBeenFullyCharged) {
            this.decay = new CooldownState(currentTime, currentTime + this.decayDuration);
        }
        return false;
    }

    /**
     * Make a weapon that stays active once fired (see `staysActive`) active on the target it has just been fired at.
     * Rather than spending a use's charge, it then loses its `drainPerSecond` in charge each second, a point at a time, until it runs out or is otherwise ended.
     */
    activate(targetId: string, currentTime: number) {
        this.activeTargetId = targetId;
        this.decayDuration = 1000 / this.getParameter('drainPerSecond');
        this.decay = new CooldownState(currentTime, currentTime + this.decayDuration);
    }

    /** Decay charge when due, a point for each interval that has passed. Return true if the weapon was discarded for running out of charge. */
    update(currentTime: number): boolean {
        // An autocharging weapon gains charge by itself until it's full, which starts its decay. A recharged one starts again.
        if (this.card && this.autochargeInterval > 0 && !this.hasBeenFullyCharged) {
            this.autochargeDue ??= currentTime + this.autochargeInterval;
            while (!this.hasBeenFullyCharged && this.autochargeDue <= currentTime) {
                this.receiveCharge(1, this.autochargeDue);
                this.autochargeDue += this.autochargeInterval;
            }
        }
        if (this.hasBeenFullyCharged) {
            this.autochargeDue = null;
        }

        while (this.card && this.decay && this.decayDuration > 0 && this.decay.endTime <= currentTime) {
            this.decay = new CooldownState(this.decay.endTime, this.decay.endTime + this.decayDuration);
            this.charge -= 1;

            if (this.discardIfEmpty()) {
                return true;
            }
        }

        return false;
    }

    /** Empty the slot, losing its charge and any modifier, and ending an active weapon. Return the card that was in it. */
    clear(): CardState | null {
        const card = this.card;
        const activeTargetId = this.activeTargetId;
        this.charge = 0;
        this.modified = false;
        this.modifierCard = null;
        this.modifierCardState = null;
        this.hasBeenFullyCharged = false;
        this.expendedCharge = 0;
        this.autochargeInterval = 0;
        this.autochargeDue = null;
        this.recharged = false;
        this.decay = null;
        this.activeTargetId = '';
        this.modifiers.clear();
        this.nextShotAdjustments.clear();
        this.sustainedAccuracy = 0;
        this.stopAiming();
        this.card = null;

        if (card && activeTargetId) {
            this.onDeactivated?.(card, activeTargetId);
        }

        return card;
    }

    /**
     * Empty the slot once its weapon is used up: when it has no charge left, or, once loaded, not enough for another shot,
     * which is lost with it as it could never be fired. An `energised` weapon stays until its charge is gone, as it can still be topped up,
     * and one with the `rechargeable` trait stays to be charged again (see `useUp`). Return whether the slot was emptied.
     */
    private discardIfEmpty(): boolean {
        const spent = this.hasBeenFullyCharged && !this.staysActive && !this.card?.hasTrait('energised') && getShotsLeft(this.charge, this.getParameters()) === 0;
        if (this.charge > 0 && !spent) {
            return false;
        }

        return this.useUp();
    }

    /**
     * Called once the weapon is used up. One with the `rechargeable` trait goes back to being charged, along with any charge it has left, but won't a second time.
     * Any other leaves its slot. Return whether it did.
     */
    useUp(): boolean {
        if (this.card?.hasTrait('rechargeable') && !this.recharged) {
            this.recharged = true;
            // A modifier is only chosen when a weapon's first loaded. From here, it can only be charged.
            this.modified = true;
            // A trait the Recharge card gave goes, but a Photonic Cannon's own stays, so this flag is what stops a second recharge.
            this.card.removeTrait('rechargeable');
            this.hasBeenFullyCharged = false;
            // A new load, which shots fired early haven't taken anything off.
            this.adjustParameter('totalCharge', this.expendedCharge);
            this.expendedCharge = 0;
            this.decay = null;
            return false;
        }

        this.clear();
        return true;
    }
}
