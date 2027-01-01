import { positionValue } from 'src/ai/evaluators/helm';
import { AiStance } from 'src/ai/types';
import { MotionKeyframe } from 'src/state/MotionKeyframe';
import { MockUp, mockTickMs, type Contact } from './MockUp';
import { getShipWorth, worth } from './worth';
import type { BotContext, Play } from './candidates';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import type { CardState } from 'src/state/CardState';
import type { Ship } from 'src/state/Ship';

/** How far ahead a bot thinks a card through, and when on the way it takes stock, in ms. Most of what cards do lasts between these. */
const stockTimes = [1000, 3000, 6000, 10_000, 14_000];

/** How often a ship that's under fire is taken to be hit, and where each hit lands in turn. */
const hitInterval = 3000;
const hitOrder: readonly ShipSystem[] = ['tactical', 'hull', 'helm', 'engineer', 'science', 'reactor'];

/** Charge that a weapon is taken to be given each second while tactical is trying something out, whatever cards that would take. */
const chargePerSecond = 1.5;
/** How lucky to imagine being with shots. Trying each says how much a better chance to hit is worth. */
const shotLuck = [0.2, 0.5, 0.8];

/** What the helm makes of anything that isn't about where the ship is, next to `positionValue`. */
const conditionInPositionTerms = 3;
const accuracyInPositionTerms = { ready: 0.5, otherwise: 0.15 };
const underWayInPositionTerms: Partial<Record<AiStance, number>> = { aggressive: 15, evasive: 20, travelling: 15 };

/** What charge held in a weapon is worth, for each point. */
const heldCharge = 0.8;

export interface Rehearsal {
    /** Whether the game would accept the play at all, as far as the bot's station can tell. */
    accepted: boolean;
    /** How much better things would go than by not playing it. In points (see `worth`), or for the helm in the terms of `positionValue`. */
    gain: number;
}

/** What's needed to try things out, besides what the evaluators need. */
export interface RehearsalScene {
    role: CrewRoleName;
    ctx: BotContext;
    contacts: readonly Contact[];
    /** How big the hits have been that the ship has been taking, or null if it isn't under fire. */
    incoming: number | null;
    /** The ship as the helm knows it: with only the weapons it has been told of. */
    asHeard: (ship: Ship) => Ship;
}

/**
 * Tries cards out on a mock-up of what the bot's station can see (see `MockUp`), to find out what they'd be worth. This is how the bots judge a card with no `aiEvaluator`:
 * the game's own rules say what it does, so nothing here knows of any card, and a card that's changed or added is judged by what it does now.
 * What a card does that a mock-up can't show, such as how an encounter reacts to it, goes unseen.
 */
export class Rehearsals {
    private readonly withoutPlay = new Map<number, number>();

    constructor(private readonly scene: RehearsalScene) {}

    try(card: CardState, play: Pick<Play, 'cardType' | 'targetType' | 'targetId'>): Rehearsal {
        const lucks = this.scene.role === 'tactical' ? shotLuck : [0.5];
        let gain = 0;

        for (const luck of lucks) {
            const withPlay = this.run(luck, card, play);
            if (withPlay === null) {
                return { accepted: false, gain: 0 };
            }

            let without = this.withoutPlay.get(luck);
            if (without === undefined) {
                without = this.run(luck, null, null)!;
                this.withoutPlay.set(luck, without);
            }
            gain += (withPlay - without) / lucks.length;
        }

        return { accepted: true, gain };
    }

    /** What things are worth on average over the time ahead, having played a card or not. Null if the game won't accept the card. */
    private run(luck: number, card: CardState | null, play: Pick<Play, 'cardType' | 'targetType' | 'targetId'> | null): number | null {
        const { role, ctx, contacts, incoming } = this.scene;
        const mock = new MockUp(ctx.ship, role, contacts, ctx.currentTime, luck);
        const { ship } = mock;

        if (role === 'tactical') {
            const { lockTargetId, lockLevel } = ctx.ship.tacticalState;
            if (lockLevel > 0) {
                mock.lockOnto(lockTargetId, lockLevel);
            }
            this.lineUpTarget(mock);
        }

        const system = ship.getCrewSystem(role);
        let total = 0;

        if (card && play) {
            const cardId = card === ctx.ship.scienceState.deflectorCard ? ship.scienceState.deflectorCard.id : card.id;
            const before = system.hand.length;
            if (!system.playCard(cardId, play.cardType, play.targetType, play.targetId)) {
                return null;
            }
            // Its place in the hand isn't a loss: it was only there to be played.
            if (system.hand.length < before) {
                total += worth.ownCard * stockTimes.length * (role === 'helm' ? conditionInPositionTerms : 1);
            }
        }

        let elapsed = 0;
        let hits = 0;
        for (const stockTime of stockTimes) {
            while (elapsed < stockTime) {
                mock.advance(mockTickMs);
                elapsed += mockTickMs;
                if (role === 'tactical') {
                    this.keepFiring(mock, mockTickMs / 1000);
                }
                if (incoming !== null && !mock.isShipLost && elapsed % hitInterval === 0) {
                    ship.damage({ amount: incoming, traits: [], targetSystem: hitOrder[hits++ % hitOrder.length] });
                }
            }
            total += this.takeStock(mock);
        }

        return total / stockTimes.length;
    }

    private takeStock(mock: MockUp): number {
        const { role, ctx, contacts, asHeard } = this.scene;
        const { ship, state } = mock;
        const condition = mock.isShipLost ? 0 : getShipWorth(ship, role, ctx.blackboard.powerRequests);

        if (role === 'helm') {
            const heard = asHeard(ship);
            const now = state.currentTime;
            const ready = heard.tacticalState.slots.some(slot => slot.hasBeenFullyCharged);
            return condition * conditionInPositionTerms
                + positionValue(ship.getPosition(now), ship.helmState.evasion, { ...ctx, ship: heard, world: state, currentTime: now, system: ship.helmState })
                + ship.helmState.weaponAccuracyModifier * (ready ? accuracyInPositionTerms.ready : accuracyInPositionTerms.otherwise)
                + (ship.helmState.activeManeuver ? underWayInPositionTerms[ctx.blackboard.stance] ?? 0 : 0);
        }

        let total = condition;
        for (const { object } of contacts) {
            const other = state.objects.get(object.id) as Ship | undefined;
            if (other) {
                total += state.factionRegistry.areHostile(ship, other) ? -getShipWorth(other) : getShipWorth(other);
            }
        }

        if (role === 'tactical') {
            total += ship.tacticalState.slots.reduce((sum, slot) => sum + slot.charge, 0) * heldCharge;
        }
        return total;
    }

    /** Tactical takes it that the helm will bring the target within reach, whatever way it's facing, as what a card does for a weapon doesn't show until it's fired. */
    private lineUpTarget({ ship, state }: MockUp) {
        const target = this.scene.ctx.target && state.objects.get(this.scene.ctx.target.id);
        if (!target) {
            return;
        }

        const now = state.currentTime;
        const { x, y, angle } = ship.getPosition(now);
        const reach = Math.min(8, ...ship.tacticalState.slots.filter(slot => slot.card).map(slot => slot.getParameter('maxRange'))) * 0.8;
        ship.motion.clear();
        ship.motion.push(new MotionKeyframe(now, x, y, angle));
        const facing = target.getPosition(now).angle;
        target.motion.clear();
        // A ship's angle goes the opposite way round to Math.atan2's.
        target.motion.push(new MotionKeyframe(now, x + Math.cos(angle) * reach, y - Math.sin(angle) * reach, facing));
        ship.updateKnownObjects(now);
        ship.tacticalState.selectTarget(target.id);
    }

    /** Charge the weapons, one after another, and fire whichever can be, at a system if one can be aimed at. */
    private keepFiring({ ship, state }: MockUp, seconds: number) {
        const targetId = this.scene.ctx.target?.id;
        const { tacticalState } = ship;

        tacticalState.slots.find(slot => slot.canBeCharged() && !slot.hasBeenFullyCharged)?.addCharge(chargePerSecond * seconds, state.currentTime);

        if (targetId === undefined || !state.objects.has(targetId)) {
            return;
        }

        const aims = [...tacticalState.subTargetsByTarget.get(targetId)?.subTargets ?? []].map(({ id }) => `${targetId}:${id}`);
        for (const slot of tacticalState.slots) {
            if (slot.card && slot.isLoaded && slot.charge > 0 && !slot.isActive && !slot.isAiming) {
                const cardType = slot.card.type as Parameters<typeof tacticalState.playWeapon>[1];
                [...aims, targetId].some(aim => tacticalState.playWeapon(slot, cardType, aim) !== null);
            }
        }
    }
}
