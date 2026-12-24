import { type } from '@colyseus/schema';
import { CardParameters } from 'common-data/features/cards/types/CardParameters';
import { getSideDirection, SystemSide } from 'common-data/features/ships/types/SystemSide';
import { helmSpeedPerSparePower } from 'common-data/features/ships/utils/powerLevel';
import { HelmSystemInfo, SystemSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import { Position } from 'common-data/features/space/types/Position';
import { clampAngle, determineAngle, parseVector } from 'common-data/features/space/utils/vectors';
import { EngineLocationTargetCardDefinition } from 'src/cards/EngineCardDefinition';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { ListenableEvent } from 'src/classes/ListenableEvent';
import { CardCooldownState } from '../CardCooldownState';
import { CardState } from '../CardState';
import { CooldownState } from '../CooldownState';
import type { World } from '../World';
import { MotionKeyframe } from '../MotionKeyframe';
import { CrewSystemState } from './CrewSystemState';
import type { GameObject } from '../GameObject';
import type { Ship } from '../Ship';

/**
 * How soon after the last maneuver finished the next one has to start, in milliseconds, to add a level of Momentum.
 * The same as `momentumWindow` in the helm's shared effects, which the helm's description of Momentum quotes.
 */
export const momentumWindow = 2000;

/**
 * How long a ship has to be still before it loses a level of Momentum, in milliseconds, and then how long it takes to lose each further level.
 * The same as `momentumDecayInterval` in the helm's shared effects, which the helm's description of Momentum quotes.
 */
export const momentumDecayInterval = 3000;

/** A maneuver shorter than this doesn't count as one to follow on from, so that tiny hops can't build Momentum. */
export const momentumMinManeuverDuration = 1000;

export class HelmState extends CrewSystemState implements HelmSystemInfo {
    constructor(setup: SystemSetupInfo, world: World, ship: Ship, scannedSystemIndex: number, initialPowerLevel: number, getCardId: () => number) {
        super(setup, 'helm', world, ship, scannedSystemIndex, initialPowerLevel, getCardId);

        // Every hit on the ship knocks a level of Momentum off, whether or not the shields stopped it.
        ship.hitReceived.addListener('momentum', () => {
            this.adjustEffectLevel('momentum', -1);
        });
    }

    @type(CardCooldownState) activeManeuver: CardCooldownState | null = null;

    /** The level of the `momentum` effect on this system, which sets it (see `momentumLevelChanged`). Held here too as the helm's own client can't see the system's effects. */
    @type('uint8') momentumLevel = 0;

    /** From when the ship last moved until it next loses a level of Momentum, for the helm's client to show. Null while the ship is moving, or has none to lose. */
    @type(CooldownState) momentumFade: CooldownState | null = null;

    /** The window in which starting a maneuver would add a level of Momentum, for the helm's client to show. Null outside it: while a maneuver is flown, after one is cut short or replaced, and once the window has closed. */
    @type(CooldownState) followOn: CooldownState | null = null;

    /** Whether the maneuver being flown is a Gun Platform one, whose card provides the `steadyPlatform` synergy tag. Held here as the helm's client can't see the tags, but needs to know whether Hold Fast can be played. */
    @type('boolean') flyingSteadyPlatform = false;

    /** The ship's evasion just now (see `evasion`), kept up to date every update, for the helm's client to show. */
    @type('int16') currentEvasion = 0;

    /** Triggered whenever a card becomes this ship's active maneuver, as it starts. */
    readonly maneuverStarted = new ListenableEvent();

    private cancellingManeuver = false;

    /** Called once when the maneuver being flown ends, however it ends (see `whenActiveManeuverEnds`). */
    private activeManeuverEnded: (() => void) | null = null;

    /** Called on every update while the maneuver being flown carries on, to steer it as it goes (see `whileActiveManeuverFlies`). */
    private activeManeuverSteering: ((currentTime: number) => void) | null = null;

    /** Whether the maneuver being flown opens the follow-on window when it finishes even if it's shorter than `momentumMinManeuverDuration` (see `setActiveManeuver`). */
    private activeManeuverOpensFollowOn = false;

    /** When the last maneuver to be flown to its end finished, or null if the last one was cut short (or was too short to count). */
    private lastManeuverEndTime: number | null = null;

    /** Where the ship was at the last update, and when it last moved or turned, to tell how long it has been still. */
    private lastPosition: Position | null = null;
    private lastMovedTime = 0;

    /** Percentage points added to the chance to hit of this ship's own weapons, by the way it's being flown (see `TacticalState.determineAccuracy`). */
    weaponAccuracyModifier = 0;

    /** Percentage points added to this ship's evasion, on top of that of the maneuver it's flying. */
    evasionModifier = 0;

    /** Percentage added to the speed of every maneuver this ship starts (see `applyMotionCard`). */
    maneuverSpeedModifier = 0;

    /** The ship this one is shadowing (see the Shadow card), and how far either side of straight behind it counts as its rear arc, in radians. Empty if it isn't shadowing one. */
    shadowTargetId = '';
    shadowRearArc = 0;

    /**
     * Whether this ship is shadowing the given one, and is within its rear arc just now: behind it, within the arc of straight behind.
     * The ship's own weapons ignore the evasion of a ship it's shadowing from there (see `TacticalState.determineAccuracy`).
     */
    isShadowingFromBehind(target: GameObject): boolean {
        if (!this.shadowTargetId || target.id !== this.shadowTargetId) {
            return false;
        }

        const { currentTime } = this.getWorld();
        const own = this.getShip().getPosition(currentTime);
        const at = target.getPosition(currentTime);
        const dx = own.x - at.x;
        const dy = own.y - at.y;
        const range = Math.hypot(dx, dy);
        if (range === 0) {
            return false;
        }

        // A ship's angle goes the opposite way round to Math.atan2's, so it points along (cos, -sin), and straight behind it is the other way.
        const dot = (dx * -Math.cos(at.angle) + dy * Math.sin(at.angle)) / range;
        return Math.acos(Math.max(-1, Math.min(1, dot))) <= this.shadowRearArc;
    }

    /**
     * The ship whose side this one is working (see the Work the Angle cards), which side, how far either side of straight out from that side counts, in radians,
     * and the percentage points added to the accuracy of this ship's weapons against systems on that side, while it's there. Empty if it isn't working one.
     */
    angleTargetId = '';
    angleSide: SystemSide | null = null;
    angleArc = 0;
    angleAccuracy = 0;

    /**
     * The side of the given ship that this one is working, if it's working one of that ship's sides and is within the arc off that side just now.
     * The ship's own weapons are more accurate against systems on that side, from there (see `TacticalState.determineAccuracy`).
     */
    getWorkedSide(target: GameObject): SystemSide | null {
        if (!this.angleSide || target.id !== this.angleTargetId) {
            return null;
        }

        const { currentTime } = this.getWorld();
        const own = this.getShip().getPosition(currentTime);
        const at = target.getPosition(currentTime);
        if (own.x === at.x && own.y === at.y) {
            return null;
        }

        const offSide = Math.abs(clampAngle(determineAngle(at, own) - getSideDirection(at.angle, this.angleSide)));
        return offSide <= this.angleArc ? this.angleSide : null;
    }

    /** How much harder this ship is to hit just now, in percentage points: the evasion of the maneuver it's flying, plus anything else that's adding to it. */
    get evasion(): number {
        return Math.max(0, (this.activeManeuver?.card?.getParameter('evasion') ?? 0) + this.evasionModifier);
    }

    /** What Momentum and other effects multiply how fast a maneuver moves by. See `getManeuverSpeedMultiplier` for helm power as well. */
    get maneuverSpeedMultiplier(): number {
        return Math.max(0.1, 1 + this.maneuverSpeedModifier / 100);
    }

    /** How much faster, in percent, the helm's power makes a maneuver of the given cost move and turn: for each level it has above the cost. */
    private getSparePowerSpeedModifier(cost: number): number {
        return Math.max(0, this.powerLevel - cost) * helmSpeedPerSparePower;
    }

    /**
     * What to multiply how fast a maneuver of the given cost moves by: Momentum and other effects, and each level of helm power above the cost,
     * so a cheap maneuver flown with plenty of power is a fast one.
     */
    getManeuverSpeedMultiplier(cost: number): number {
        return Math.max(0.1, 1 + (this.maneuverSpeedModifier + this.getSparePowerSpeedModifier(cost)) / 100);
    }

    /** What to multiply how fast a maneuver of the given cost turns by: only each level of helm power above the cost, as Momentum and other effects only speed up moving. */
    getManeuverTurnMultiplier(cost: number): number {
        return 1 + this.getSparePowerSpeedModifier(cost) / 100;
    }

    update(currentTime: number) {
        this.updateManeuver(currentTime);
        this.updateFollowOn(currentTime);
        this.updateEvasion();
        this.loseMomentumIfStill(currentTime);
    }

    private updateEvasion() {
        const evasion = Math.round(this.evasion);
        if (evasion !== this.currentEvasion) {
            this.currentEvasion = evasion;

            // Scans show it, and the effects that add to it don't announce that.
            this.scienceScanDataChanged.invoke();
        }
    }

    private updateManeuver(currentTime: number) {
        if (this.activeManeuver) {
            if (currentTime >= this.activeManeuver.endTime) {
                const duration = this.activeManeuver.endTime - this.activeManeuver.startTime;
                const opensFollowOn = this.activeManeuverOpensFollowOn;
                this.discardActiveManeuver();

                if (duration >= momentumMinManeuverDuration || opensFollowOn) {
                    this.lastManeuverEndTime = currentTime;
                    this.followOn = new CooldownState(currentTime, currentTime + momentumWindow);
                }
            } else if (this.cancellingManeuver || this.powerLevel < this.activeManeuver.power || this.health <= 0) {
                // A ship can't finish a maneuver that it has called off, or no longer has the power for, or the helm to fly: one with every card damaged is out.
                // End the current maneuver early by slowing to a stop, reaching where we would be in 0.25s over 0.75s instead.
                // Keyframe times are in milliseconds. Start from a "now" keyframe, so the slowdown begins from where the ship currently is.
                const ship = this.getShip();
                const currentPosition = ship.getPosition(currentTime);
                const endPosition = ship.getPosition(currentTime + 250);

                ship.setMotion(
                    new MotionKeyframe(currentTime, currentPosition.x, currentPosition.y, currentPosition.angle),
                    new MotionKeyframe(currentTime + 750, endPosition.x, endPosition.y, endPosition.angle)
                );

                this.discardActiveManeuver();
            } else {
                this.activeManeuverSteering?.(currentTime);
            }
        } else if (this.cancellingManeuver) {
            this.cancellingManeuver = false;
        }
    }

    override playLocationCard(cardInstance: CardState, cardDefinition: EngineLocationTargetCardDefinition, targetId: string, parameters: CardParameters): boolean {
        const targetVector = parseVector(targetId);
        if (targetVector === null) {
            console.log('invalid location target', targetId);
            return false;
        }

        if (!cardDefinition.play(this.getWorld(), this.getShip(), cardInstance, cardDefinition, targetVector, parameters)) {
            console.log('card refused to play');
            return false;
        }

        return true;
    }

    /** Called by the `momentum` effect whenever its level changes, to keep this system's copy of it in step. */
    momentumLevelChanged(level: number) {
        this.momentumLevel = level;

        if (level <= 0) {
            this.momentumFade = null;
        }
    }

    /** Close the follow-on window once it has run out. */
    private updateFollowOn(currentTime: number) {
        if (this.followOn && currentTime > this.followOn.endTime) {
            this.followOn = null;
        }
    }

    /** A ship that hasn't moved or turned for longer than the decay interval loses a level of Momentum, and another each time that passes again. */
    private loseMomentumIfStill(currentTime: number) {
        const position = this.getShip().getPosition(currentTime);
        const last = this.lastPosition;
        this.lastPosition = position;

        if (!last || Math.abs(position.x - last.x) > 1e-6 || Math.abs(position.y - last.y) > 1e-6 || Math.abs(position.angle - last.angle) > 1e-6) {
            this.lastMovedTime = currentTime;
            this.momentumFade = null;
            return;
        }

        if (this.momentumLevel <= 0) {
            return;
        }

        if (this.momentumFade === null) {
            this.momentumFade = new CooldownState(this.lastMovedTime, this.lastMovedTime + momentumDecayInterval);
        }

        if (currentTime >= this.momentumFade.endTime) {
            // Each level takes as long again to go as the last did, however late this noticed. Losing the last one clears the fade (see `momentumLevelChanged`).
            const nextEnd = this.momentumFade.endTime + momentumDecayInterval;
            this.adjustEffectLevel('momentum', -1);

            if (this.momentumLevel > 0) {
                this.momentumFade = new CooldownState(nextEnd - momentumDecayInterval, nextEnd);
            }
        }
    }

    /**
     * Have the given card be the maneuver this ship is flying, until the time it ends. Any maneuver it was already flying ends here.
     * Starting a Momentum card (one whose synergy provides or wants it) soon enough after the last maneuver finished, whatever that was, adds a level of Momentum.
     *
     * @param options.cutsShort Whether this maneuver cuts the one being flown short, and counts as that one ending: it adds a level of Momentum, as following on from it would,
     * rather than earning nothing as replacing a maneuver usually does. That only holds if the one it replaces was long enough to open the follow-on window
     * (see `momentumMinManeuverDuration`), and wasn't itself one that cut another short. Either way, such a maneuver opens the follow-on window when it finishes, however short it is.
     */
    setActiveManeuver(maneuver: CardCooldownState, options: { cutsShort?: boolean } = {}) {
        const currentTime = this.getWorld().currentTime;
        const replaced = this.activeManeuver;

        // Only a Momentum card (one that builds or spends it) gains a level by following on: other styles' maneuvers don't quietly build it.
        const synergy = getCardDefinition(maneuver.card.type).synergy;
        const isMomentumCard = !!synergy?.provides?.includes('momentum') || !!synergy?.wants?.includes('momentum');
        const followsOn = isMomentumCard && (replaced === null
            ? this.lastManeuverEndTime !== null && currentTime - this.lastManeuverEndTime <= momentumWindow
            : !!options.cutsShort
                && !this.activeManeuverOpensFollowOn
                && replaced.endTime - replaced.startTime >= momentumMinManeuverDuration);

        if (this.activeManeuver) {
            this.discardActiveManeuver();
        }

        this.activeManeuver = maneuver;
        this.flyingSteadyPlatform = synergy?.provides?.includes('steadyPlatform') ?? false;
        this.activeManeuverOpensFollowOn = !!options.cutsShort;
        this.markCardSlotted(maneuver.card);

        // The ship is under way from now, even if it hasn't had time to get anywhere yet.
        this.lastMovedTime = currentTime;
        this.momentumFade = null;
        this.lastManeuverEndTime = null;
        this.followOn = null;

        if (followsOn) {
            this.adjustEffectLevel('momentum', 1);
        }

        this.maneuverStarted.triggerListeners();
        this.scienceScanDataChanged.invoke();
    }

    /** Have something done when the maneuver now being flown ends, whether it's flown to its end or cut short. Anything already waiting for that is still done, first. */
    whenActiveManeuverEnds(callback: () => void) {
        if (this.activeManeuver) {
            const previous = this.activeManeuverEnded;
            this.activeManeuverEnded = previous ? () => {
                previous();
                callback();
            } : callback;
        }
    }

    /** Make the maneuver now being flown last longer, by the given time in milliseconds. A maneuver that was flying to a point holds still there for it. Returns false if none is being flown. */
    extendActiveManeuver(duration: number): boolean {
        if (!this.activeManeuver) {
            return false;
        }

        this.activeManeuver.endTime += duration;
        this.scienceScanDataChanged.invoke();
        return true;
    }

    /** Have something done on every update while the maneuver now being flown carries on, e.g. to change its course. It stops when that maneuver ends. */
    whileActiveManeuverFlies(callback: (currentTime: number) => void) {
        if (this.activeManeuver) {
            this.activeManeuverSteering = callback;
        }
    }

    /** A card that has just become the active maneuver stays out of the deck until that ends, however it was played. */
    protected override putCardAway(card: CardState, cardIndex: number, playedIntoSlot: boolean): void {
        super.putCardAway(card, cardIndex, playedIntoSlot || this.activeManeuver?.card === card);
    }

    protected override getSlotCards(): CardState[] {
        return this.activeManeuver ? [this.activeManeuver.card] : [];
    }

    cancelActiveManeuver() {
        this.cancellingManeuver = true;
    }

    private discardActiveManeuver() {
        const maneuver = this.activeManeuver;
        if (maneuver) {
            // Cleared first, so that its card is treated as one that has been played, not one that's being flown.
            this.activeManeuver = null;
            this.flyingSteadyPlatform = false;
            this.activeManeuverSteering = null;
            this.activeManeuverOpensFollowOn = false;
            this.lastManeuverEndTime = null;
            this.followOn = null;
            this.markCardUnslotted(maneuver.card);
            this.putCardAway(maneuver.card, -1, false);

            this.finishManeuverEnded();
            this.scienceScanDataChanged.invoke();
        }

        this.cancellingManeuver = false;
    }

    private finishManeuverEnded() {
        const ended = this.activeManeuverEnded;
        this.activeManeuverEnded = null;
        ended?.();
    }

    cleanupAfterEncounter() {
        this.activeManeuver = null;
        this.flyingSteadyPlatform = false;
        this.activeManeuverSteering = null;
        this.activeManeuverOpensFollowOn = false;
        this.cancellingManeuver = false;
        this.finishManeuverEnded();
        this.lastManeuverEndTime = null;
        this.followOn = null;
        this.currentEvasion = 0;
        this.lastPosition = null;
        this.momentumFade = null;
        super.cleanupAfterEncounter();
    }
}
