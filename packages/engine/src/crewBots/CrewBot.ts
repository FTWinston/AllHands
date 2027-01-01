import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { FiringState } from 'common-data/features/space/types/FiringState';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getFiringSolution } from 'common-data/features/space/utils/getFiringSolution';
import { getFiringState } from 'common-data/features/space/utils/getFiringState';
import { distance } from 'common-data/features/space/utils/vectors';
import { EngineerOfficer } from 'src/ai/officers/EngineerOfficer';
import { PLAY_THRESHOLD, SWITCHING_COST } from 'src/ai/officers/Officer';
import { TacticalOfficer } from 'src/ai/officers/TacticalOfficer';
import { SKILL_NOISE_SCALE, SKILL_SKIP_CHANCE, type CandidateAction, type CandidatePlay, type EvaluationContext, type ResolvedAiConfig, type AiStance } from 'src/ai/types';
import { getSystemEffectDefinition } from 'src/effects/getEngineSystemEffectDefinition';
import { AiShip } from 'src/state/AiShip';
import { Ship } from 'src/state/Ship';
import { getOutlook, getScanOrder, type BotContext, type Play, type Rehearse } from './candidates';
import { isCalled } from './isCalled';
import { Rehearsals, type Rehearsal } from './rehearse';
import { sendCommand } from './sendCommand';
import type { CrewTalk, HeardWeapon } from './crewTalk';
import type { Contact, KnownTrouble } from './MockUp';
import type { CardTracker } from './tracker';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { IRandom } from 'common-data/types/IRandom';
import type { Campaign } from 'src/campaign/Campaign';
import type { RunRecorder } from 'src/runLog/RunRecorder';
import type { CardState } from 'src/state/CardState';
import type { GameObject } from 'src/state/GameObject';
import type { GameState } from 'src/state/GameState';
import type { PlayerShip } from 'src/state/PlayerShip';

/** How often a bot looks over its screen, when it has nothing under way. */
const thinkInterval = 500;
/** The least time between two things one crew member does. */
const actionInterval = 800;
/** How long a bot leaves alone a play that the game turned down. */
const refusalCooldown = 10_000;
/** How long a hand stays full with nothing worth doing before the bot throws a card away. */
const fullHandPatience = 8000;
/** How long after being hit the ship still counts as under fire. */
const underFireDuration = 5000;
/** A new target must be this much closer before tactical switches to it. */
const targetSwitchFactor = 1.25;
/** How long a bot goes by what it made of a card before thinking it through again. */
const rehearsalLasts = 4000;
/** How near a ship on the same side has to be for the crew to think of doing something with it, and how many of them they keep in mind. */
const friendRange = 12;
const maxFriends = 2;
/** An encounter deals cards for the crew to use, and what they're for is often something that only it knows. Some stay in the hand, to be played again and again. */
const priorityScore = 60;
const dealtScore = 25;
const minRepeatInterval = 15_000;
/** With one thing in the deflector, firing it can wait for another; with more, it's best used. */
const deflectorBias = { ready: 20, started: -15 };

/** Everything a bot shares with the rest of the run. */
export interface BotWorld {
    state: GameState;
    campaign: Campaign;
    ship: PlayerShip;
    talk: CrewTalk;
    tracker: CardTracker;
    random: IRandom;
    skill: number;
    /** The cards that each station started with. */
    decks: Record<CrewRoleName, readonly CardType[]>;
    /** Whether bots play cards that they can see no good in when there's nothing better to do, to see what happens. */
    tryEverything: boolean;
    /** Something went wrong that isn't the game's doing alone. */
    report: (problem: string) => void;
    /** Records what a bot did, if the run is being traced. */
    note?: (role: CrewRoleName, line: string) => void;
    /** Writes the run to a log, if there's to be one. */
    recorder?: RunRecorder;
}

/** Something a bot has decided to do, and will have done once it's had time to. */
interface Action {
    type: 'playCard' | 'repair' | 'ejectWeapon';
    message: unknown;
    score: number;
    cost: number;
    interrupts?: boolean;
    /** The hand card it uses, if any, and what becomes of it. */
    card?: { id: number; fate: 'played' | 'spent' | 'discarded' };
    /** The loaded weapon it fires. */
    fires?: CardState;
}

/**
 * One crew member. It looks at what its station can see, decides what it most wants to do, and does it after a moment, through the same commands a player's phone sends.
 */
export class CrewBot {
    private nextThink: number;
    private lastThink: number;
    private pending: { action: Action; at: number } | null = null;
    private readonly cooldowns = new Map<string, number>();
    /** What it made of each way to play each card, and when. */
    private readonly rehearsed = new Map<string, { at: number; result: Rehearsal }>();
    /** When it last played each card. */
    private readonly lastPlayed = new Map<number, number>();
    /** What it has done to other ships, as it saw it happen. */
    private readonly trouble = new Map<string, KnownTrouble[]>();
    private fullHandSince: number | null = null;
    private lastHealth = Infinity;
    private lastHit = -Infinity;
    /** How big the hits on the ship have been lately. */
    private hitSize = 0;
    private readonly config: ResolvedAiConfig;
    private readonly tacticalStanding: ((ctx: EvaluationContext) => CandidatePlay[]) | null;
    private readonly engineerStanding: ((ctx: EvaluationContext) => CandidatePlay[]) | null;
    private worth = new Map<CardState, number>();

    constructor(readonly role: CrewRoleName, private readonly bot: BotWorld) {
        const { ship, state, skill } = bot;
        this.config = { goal: { type: 'search-and-destroy' }, skill, fleeThreshold: 0, priorities: { helm: 1, tactical: 1, science: 1, engineer: 1 } };
        this.lastThink = state.currentTime;
        this.nextThink = state.currentTime + bot.random.getFloat(0, thinkInterval);

        // The enemy AI's firing, charging, unloading and repairing are reused, without its way of carrying them out.
        // What can be spent is judged by the bot's own sense of each card's worth, as the AI's only knows cards with an evaluator.
        const worstCard = (ctx: EvaluationContext, filter?: (card: CardState) => boolean) => this.findWorstCard(ctx.system.hand, filter);

        class Tactical extends TacticalOfficer {
            standing(ctx: EvaluationContext) {
                return this.standingCandidates(ctx);
            }

            protected override findWorstCard(ctx: EvaluationContext, filter?: (card: CardState) => boolean) {
                return worstCard(ctx, filter);
            }
        }

        class Engineer extends EngineerOfficer {
            standing(ctx: EvaluationContext) {
                return this.standingCandidates(ctx);
            }

            protected override findWorstCard(ctx: EvaluationContext, filter?: (card: CardState) => boolean) {
                return worstCard(ctx, filter);
            }
        }

        const tactical = role === 'tactical' ? new Tactical(ship, state, this.config) : null;
        const engineer = role === 'engineer' ? new Engineer(ship, state, this.config) : null;
        this.tacticalStanding = tactical && (ctx => tactical.standing(ctx));
        this.engineerStanding = engineer && (ctx => engineer.standing(ctx));
    }

    private findWorstCard(hand: Iterable<CardState>, filter?: (card: CardState) => boolean): CardState | null {
        let worst: CardState | null = null;
        for (const card of hand) {
            if (card.isDamaged || card.hasTrait('priority') || (filter && !filter(card))) {
                continue;
            }
            if (!worst || (this.worth.get(card) ?? 0) < (this.worth.get(worst) ?? 0)) {
                worst = card;
            }
        }
        return worst;
    }

    update() {
        const now = this.bot.state.currentTime;

        if (this.pending) {
            if (now >= this.pending.at) {
                const { action } = this.pending;
                this.pending = null;
                this.nextThink = now + actionInterval;
                this.carryOut(action);
            }
            return;
        }

        if (now < this.nextThink) {
            return;
        }
        this.nextThink = now + thinkInterval;

        const seconds = (now - this.lastThink) / 1000;
        this.lastThink = now;
        this.think(now, seconds);
    }

    private think(now: number, seconds: number) {
        const { ship, talk, tracker, random, skill, tryEverything } = this.bot;
        const system = ship.getCrewSystem(this.role);

        if (this.role === 'tactical') {
            this.chooseTarget(now);
            this.callWeapons(now);
        }

        const ctx = this.createContext(now);
        const actions: Action[] = [];
        this.worth = new Map();

        const rehearse = this.startRehearsals(ctx);

        for (const card of system.hand) {
            if (card.isDamaged || card.hasTrait('unplayable')) {
                tracker.status(card.id, card.isDamaged ? 'damaged' : 'unplayable', seconds);
                continue;
            }

            const { plays, pointless, hadTargets } = getOutlook(card, ctx, rehearse, this.getPurpose(card, now));
            this.worth.set(card, Math.max(0, ...plays.map(play => play.score)));

            if (tryEverything) {
                plays.push(...pointless.map(play => ({ ...play, score: PLAY_THRESHOLD + 1 })));
            }

            const open = plays.filter(play => (this.cooldowns.get(playKey(card.id, play)) ?? 0) <= now);
            const wanted = open.filter(play => play.score >= PLAY_THRESHOLD);
            const status = wanted.length > 0
                ? wanted.some(play => play.cost <= system.powerLevel) ? 'playable' : 'unaffordable'
                : pointless.length > 0 || open.length > 0 ? 'pointless' : hadTargets ? 'refused' : 'noTarget';
            tracker.status(card.id, status, seconds);

            actions.push(...open.map(play => ({
                type: 'playCard' as const,
                message: { cardId: card.id, cardType: play.cardType, targetType: play.targetType, targetId: play.targetId },
                score: play.score,
                cost: play.cost,
                interrupts: play.interrupts,
                card: { id: card.id, fate: 'played' as const },
            })));
        }

        actions.push(...this.standingActions(ctx, rehearse));

        // A less skilled player sometimes misses their moment, and misjudges what's worth doing.
        if (skill < 1 && random.getBoolean(SKILL_SKIP_CHANCE * (1 - skill))) {
            return;
        }
        for (const action of actions) {
            action.score += (action.interrupts ? -SWITCHING_COST : 0) + (skill < 1 ? random.getFloat(-1, 1) * SKILL_NOISE_SCALE * (1 - skill) : 0);
        }
        actions.sort((a, b) => b.score - a.score);

        for (const action of actions) {
            if (action.score < PLAY_THRESHOLD) {
                break;
            }

            if (action.cost > system.powerLevel) {
                if (action.cost <= system.maxPowerLevel) {
                    talk.askForPower(this.role, action.cost, now);
                }
                continue;
            }

            this.decide(action, now);
            this.fullHandSince = null;
            return;
        }

        this.throwAwayIfStuck(now);
    }

    /** What a card the encounter has dealt is worth playing for, besides what it does by itself. One that stays in the hand isn't played again until what it did last time has run out. */
    private getPurpose(card: CardState, now: number): number {
        const lastPlayed = this.lastPlayed.get(card.id);
        if (lastPlayed !== undefined && now - lastPlayed < Math.max(minRepeatInterval, card.getParameter('duration') * 1000)) {
            return 0;
        }
        if (card.hasTrait('priority')) {
            return priorityScore;
        }
        return this.bot.decks[this.role].includes(card.type) || card.hasTrait('expendable') ? 0 : dealtScore;
    }

    /** A hand that stays full draws nothing, so the player throws away whatever they want least. */
    private throwAwayIfStuck(now: number) {
        const system = this.bot.ship.getCrewSystem(this.role);
        if (system.hand.length < system.maxHandSize) {
            this.fullHandSince = null;
            return;
        }

        this.fullHandSince ??= now;
        const worst = this.findWorstCard(system.hand, card => !card.hasTrait('primary') && !card.hasTrait('unplayable'));
        if (worst && now - this.fullHandSince >= fullHandPatience) {
            this.fullHandSince = null;
            this.decide({
                type: 'playCard',
                message: { cardId: worst.id, cardType: worst.type, targetType: 'any', targetId: 'discard' },
                score: 0,
                cost: 0,
                card: { id: worst.id, fate: 'discarded' },
            }, now);
        }
    }

    /**
     * How to try out a card on a mock-up of what this station can see (see `Rehearsals`), as things are now. What came of trying the same thing a moment ago still holds,
     * as nobody thinks everything through afresh twice a second.
     */
    private startRehearsals(ctx: BotContext): Rehearse {
        const { state, report } = this.bot;
        const now = state.currentTime;
        const rehearsals = new Rehearsals({
            role: this.role,
            ctx,
            contacts: this.getContacts(ctx),
            incoming: now - this.lastHit < underFireDuration ? this.hitSize : null,
            asHeard: ship => withHeardWeapons(ship, this.bot.talk.heardWeapons(now)),
        });

        for (const [key, { at }] of this.rehearsed) {
            if (now - at >= rehearsalLasts) {
                this.rehearsed.delete(key);
            }
        }

        return (card, play) => {
            const key = playKey(card.id, play);
            const known = this.rehearsed.get(key);
            if (known) {
                return known.result;
            }

            let result: Rehearsal;
            try {
                result = rehearsals.try(card, play);
            } catch (error) {
                report(`exception while thinking about ${play.cardType}: ${error instanceof Error ? error.stack?.split('\n').slice(0, 3).join(' ') : String(error)}`);
                result = { accepted: false, gain: 0 };
            }
            this.rehearsed.set(key, { at: now, result });
            return result;
        };
    }

    /** The other ships that matter to this station, as it can see them. The engineer only has the viewscreen to go by, so only thinks of friends that are close at hand. */
    private getContacts(ctx: BotContext): Contact[] {
        const { state, ship } = this.bot;
        const now = state.currentTime;
        const own = ship.getPosition(now);
        const { scannedHull } = ship;

        const hostiles = this.role === 'engineer' || !ctx.target
            ? []
            : [
                ctx.target,
                // A burst can catch others too.
                ...this.role === 'science'
                    ? this.getKnownShips().filter(other => other !== ctx.target && state.factionRegistry.areHostile(ship, other) && distance(own, other.getPosition(now)) <= friendRange).slice(0, 1)
                    : [],
            ];

        return [...hostiles, ...this.role === 'helm' || this.role === 'engineer' ? ctx.friends : []].map((object) => {
            const scanOrder = this.role === 'science' ? getScanOrder(ship, object.id) : [];
            return {
                object,
                relationship: state.factionRegistry.getRelationship(ship, object),
                hull: (this.role === 'science' || this.role === 'tactical') && scannedHull.targetId === object.id ? { shield: scannedHull.shield } : null,
                identified: this.role === 'tactical'
                    ? [...ship.tacticalState.subTargetsByTarget.get(object.id)?.subTargets ?? []].map(({ system }) => system)
                    : scanOrder.filter(system => system !== null),
                scanOrder,
                trouble: (this.trouble.get(object.id) ?? []).filter(({ until }) => until === null || until > now),
            };
        });
    }

    private getKnownShips(): GameObject[] {
        const { state, ship } = this.bot;
        return [...ship.knownObjects]
            .map(id => state.objects.get(id))
            .filter((object): object is GameObject => object !== undefined && object !== ship && 'hullState' in object);
    }

    /** Science and tactical know what they've just done to a ship, though their screens don't go on showing it. */
    private watchTrouble(targetId: string, act: () => boolean): boolean {
        const target = this.role === 'science' || this.role === 'tactical' ? this.bot.state.objects.get(targetId) : undefined;
        if (!(target instanceof Ship)) {
            return act();
        }

        const look = () => [...target.engineerState.systems].flatMap(tile => [...tile.effects]
            .filter(effect => getSystemEffectDefinition(effect.type).category === SystemEffectCategory.Negative)
            .map((effect): KnownTrouble => ({ system: tile.system, effect: effect.type, level: effect.level, until: effect.progress?.endTime ?? null })));
        const isSame = (a: KnownTrouble) => (b: KnownTrouble) => a.system === b.system && a.effect === b.effect;

        const before = look();
        const accepted = act();
        const caused = look().filter(now => !before.some(then => isSame(now)(then) && then.level === now.level && then.until === now.until));
        if (caused.length > 0) {
            this.trouble.set(targetId, [...(this.trouble.get(targetId) ?? []).filter(known => !caused.some(isSame(known))), ...caused]);
        }
        return accepted;
    }

    private decide(action: Action, now: number) {
        const { random, skill } = this.bot;
        // Pulling the trigger takes less thought than choosing a card.
        const reaction = (0.5 + 2 * (1 - skill)) * random.getFloat(0.7, 1.3) * (action.fires ? 0.5 : 1);
        this.pending = { action, at: now + reaction * 1000 };
    }

    private carryOut(action: Action) {
        const { state, campaign, ship, tracker } = this.bot;
        const system = ship.getCrewSystem(this.role);

        // The card can have gone while the bot was making up its mind.
        if (action.card && !system.hand.some(card => card.id === action.card!.id)) {
            return;
        }

        const accepted = this.watchTrouble(ship.tacticalState.selectedTargetId, () => sendCommand(state, campaign, ship, this.role, action.type, action.message, this.bot.recorder));
        this.bot.note?.(this.role, `${action.type} ${JSON.stringify(action.message)}${action.fires ? ` (fires ${action.fires.type})` : ''}${accepted ? '' : ' REFUSED'}`);

        if (accepted) {
            if (action.card?.fate === 'played') {
                this.lastPlayed.set(action.card.id, state.currentTime);
            }
            // This may have done what it had in mind for another card, so it thinks that through again. What it saw no use for can wait.
            for (const [key, { result }] of this.rehearsed) {
                if (result.accepted && result.gain > 0) {
                    this.rehearsed.delete(key);
                }
            }
            if (action.card) {
                tracker.acted(action.card.id, action.card.fate);
            }
            if (action.fires) {
                tracker.tally(this.role, action.fires.type).shots++;
            }
        } else if (action.fires) {
            tracker.tally(this.role, action.fires.type).refusals++;
        } else if (action.card && action.card.fate !== 'discarded') {
            // The player is told straight away, and can try something else.
            this.nextThink = state.currentTime + thinkInterval / 2;

            this.cooldowns.set(playKey(action.card.id, action.message as Play), state.currentTime + refusalCooldown);
            const type = system.hand.find(card => card.id === action.card!.id)!.type;
            tracker.tally(this.role, type).refusals++;
        }
    }

    /** What the station can do other than play a hand card: fire and unload weapons, repair, and fire the deflector. */
    private standingActions(ctx: BotContext, rehearse: Rehearse): Action[] {
        const { ship } = this.bot;
        const standing = this.tacticalStanding ?? this.engineerStanding;
        const out: Action[] = standing ? standing(ctx).flatMap(candidate => this.toAction(candidate.action, candidate.score, candidate.cost)) : [];

        if (this.role === 'tactical' && ctx.target) {
            // The enemy AI only fires a weapon that has been fully charged, but one with a hair trigger can go sooner.
            const solution = getFiringSolution(ship.motion, ctx.target.motion, ctx.currentTime);
            for (const slot of ship.tacticalState.slots) {
                if (slot.card && slot.isLoaded && !slot.isAiming && !slot.hasBeenFullyCharged && getFiringState(solution, true, slot.charge, slot.getParameters()) === FiringState.CanFire) {
                    out.push({
                        type: 'playCard',
                        message: { cardId: slot.card.id, cardType: slot.card.type, targetType: 'enemy', targetId: ctx.target.id },
                        score: 80,
                        cost: 0,
                        fires: slot.card,
                    });
                }
            }
        }

        // Something that has to be stopped without being destroyed is only shot at where that would stop it, once anyone knows where that is.
        if (this.role === 'tactical' && ctx.target && this.isToBeDisabled(ctx.target) && ship.tacticalState.subTargetsByTarget.get(ctx.target.id)?.subTargets.length) {
            const { id } = ctx.target;
            return out.filter(action => !action.fires || (action.message as Play).targetId !== id);
        }

        const { deflectorCard, deflectorCooldown, modifierSlotCard, substanceSlotCard, deliverySlotCard } = ship.scienceState;
        const loaded = [modifierSlotCard, substanceSlotCard, deliverySlotCard].filter(card => card !== null).length;
        if (this.role === 'science' && ctx.target && loaded > 0 && !deflectorCooldown) {
            const play = { cardType: deflectorCard.type, targetType: 'enemy' as const, targetId: ctx.target.id };
            const cost = deflectorCard.getParameter('cost');
            const { accepted, gain } = cost <= ship.scienceState.powerLevel ? rehearse(deflectorCard, play) : { accepted: true, gain: 5 };
            if (accepted && gain > 0) {
                out.push({
                    type: 'playCard',
                    message: { cardId: deflectorCard.id, ...play },
                    score: PLAY_THRESHOLD + gain * 5 + (loaded > 1 ? deflectorBias.ready : deflectorBias.started),
                    cost,
                    fires: deflectorCard,
                });
            }
        }

        return out;
    }

    private toAction(action: CandidateAction, score: number, cost: number): Action[] {
        const { ship } = this.bot;
        const hand = ship.getCrewSystem(this.role).hand;

        switch (action.kind) {
            case 'playCard': {
                const { cardId, cardType, targetType, targetId } = action;
                const message = { cardId, cardType, targetType, targetId };
                if (targetType === 'system' && targetId === 'repair') {
                    return [{ type: 'playCard', message, score, cost, card: { id: cardId, fate: 'spent' } }];
                }
                const weapon = ship.tacticalState.slots.find(slot => slot.card?.id === cardId)?.card ?? undefined;
                return [{ type: 'playCard', message, score, cost, fires: weapon }];
            }
            case 'chargeWeaponSlot': {
                const card = hand.find(candidate => candidate.id === action.cardId);
                return card
                    ? [{ type: 'playCard', message: { cardId: card.id, cardType: card.type, targetType: 'any', targetId: `charge:${action.slotId}` }, score, cost, card: { id: card.id, fate: 'spent' } }]
                    : [];
            }
            case 'repair':
                return [{ type: 'repair', message: { system: action.system }, score, cost }];
            case 'ejectWeapon':
                return [{ type: 'ejectWeapon', message: { slotId: action.slotId }, score, cost }];
            default:
                return [];
        }
    }

    /** Tactical picks what to aim at, as a player does on their phone, which is what the helm's screen then marks. */
    private chooseTarget(now: number) {
        const { state, campaign, ship } = this.bot;
        const own = ship.getPosition(now);
        const objective = state.encounter?.objective;
        const known = this.getKnownShips();
        const hostiles = known.filter(object => state.factionRegistry.areHostile(ship, object));

        const mustGet = hostiles.find(object => this.isToBeDisabled(object));
        // Whoever threatens a ship in the crew's care comes first.
        const inCare = objective?.type === 'protect' ? known.filter(object => isCalled(object.name, objective.subject)) : [];
        const from = inCare.length > 0 ? inCare.map(object => object.getPosition(now)) : [own];
        const range = (object: GameObject) => Math.min(...from.map(position => distance(position, object.getPosition(now))));

        const current = hostiles.find(object => object.id === ship.tacticalState.selectedTargetId);
        const nearest = hostiles.reduce<GameObject | undefined>((best, object) => (!best || range(object) < range(best) ? object : best), undefined);

        const chosen = mustGet ?? (current && nearest && range(current) <= range(nearest) * targetSwitchFactor ? current : nearest);
        const targetId = chosen?.id ?? '';
        if (targetId !== ship.tacticalState.selectedTargetId) {
            sendCommand(state, campaign, ship, 'tactical', 'selectTarget', { targetId }, this.bot.recorder);
        }
    }

    /** Whether the crew has been told to stop this ship, rather than to destroy it. */
    private isToBeDisabled({ name }: GameObject): boolean {
        const objective = this.bot.state.encounter?.objective;
        return objective?.type === 'disable' && isCalled(name, objective.subject);
    }

    private callWeapons(now: number) {
        const weapons: HeardWeapon[] = this.bot.ship.tacticalState.slots
            .filter(slot => slot.card)
            .map(slot => ({ charged: slot.hasBeenFullyCharged, parameters: slot.getParameters() }));
        this.bot.talk.sayWeapons(weapons, now);
    }

    private createContext(now: number): BotContext {
        const { state, ship, talk } = this.bot;

        const health = ship.hullState.health + ship.hullState.shield;
        if (health < this.lastHealth) {
            if (this.lastHealth !== Infinity) {
                const lost = this.lastHealth - health;
                this.hitSize = this.hitSize === 0 ? lost : (this.hitSize + lost) / 2;
                this.lastHit = now;
            }
        }
        this.lastHealth = health;

        const targetId = ship.tacticalState.selectedTargetId;
        const target = (targetId && ship.knownObjects.has(targetId) && state.objects.get(targetId)) || null;
        const own = ship.getPosition(now);

        // Somewhere the crew has to get to, or something it has to get back, once nobody's in the way.
        const objective = state.encounter?.objective;
        const subject = objective && (objective.type === 'reach' || (objective.type === 'recover' && !target))
            ? [...ship.knownObjects].map(id => state.objects.get(id)).find(object => object && isCalled(object.name, objective.subject))
            : undefined;

        const stance: AiStance = subject ? 'travelling'
            : !target ? 'holding'
                : objective?.type === 'survive' || ship.hullState.health < ship.hullState.maxHealth / 2 ? 'evasive' : 'aggressive';

        const heard = talk.heardWeapons(now);
        const minRange = Math.max(0, ...heard.map(weapon => weapon.parameters['minRange'] ?? 0));
        const maxRange = Math.min(...heard.map(weapon => weapon.parameters['maxRange'] ?? Infinity));
        const destination = (subject ?? target ?? (isAdrift(ship, state) ? nearestAiShip(ship, state, now) : null))?.getPosition(now) ?? null;

        return {
            ship,
            heardShip: this.role === 'helm' ? withHeardWeapons(ship, heard) : ship,
            world: state,
            system: ship.getCrewSystem(this.role),
            currentTime: now,
            config: this.config,
            target,
            friends: this.getKnownShips()
                .filter(other => state.factionRegistry.getRelationship(ship, other) === RelationshipType.Friendly && distance(own, other.getPosition(now)) <= friendRange)
                .sort((a, b) => distance(own, a.getPosition(now)) - distance(own, b.getPosition(now)))
                .slice(0, maxFriends),
            blackboard: {
                goal: 'search-and-destroy',
                targetId: target?.id ?? null,
                lastKnownTargetPosition: null,
                stance,
                desiredRange: Number.isFinite(maxRange) ? { min: minRange, max: Math.max(minRange + 1, maxRange) } : { min: 2, max: 8 },
                destination: destination ? { x: destination.x, y: destination.y } : { x: own.x, y: own.y },
                focusSystem: ship.tacticalState.subTargetsByTarget.get(targetId)?.subTargets[0]?.system ?? null,
                powerRequests: new Map(talk.heardPowerRequests(now).map(request => [request.system, { desiredLevel: request.level, expires: request.expires }])),
            },
        };
    }
}

function playKey(cardId: number, play: Pick<Play, 'cardType' | 'targetType' | 'targetId'>) {
    return `${cardId}|${play.cardType}|${play.targetType}|${play.targetId}`;
}

/** With nothing hostile in sight, the helm heads for whatever ship it can see. */
function isAdrift(ship: PlayerShip, state: GameState) {
    return ![...ship.knownObjects].some((id) => {
        const object = state.objects.get(id);
        return object !== undefined && state.factionRegistry.areHostile(ship, object);
    });
}

function nearestAiShip(ship: PlayerShip, state: GameState, now: number): GameObject | null {
    const own = ship.getPosition(now);
    let nearest: GameObject | null = null;
    for (const id of ship.knownObjects) {
        const object = state.objects.get(id);
        if (object instanceof AiShip && (!nearest || distance(own, object.getPosition(now)) < distance(own, nearest.getPosition(now)))) {
            nearest = object;
        }
    }
    return nearest;
}

/** The ship as the helm knows it: the weapons are as tactical last described them. */
function withHeardWeapons<TShip extends Ship>(ship: TShip, weapons: HeardWeapon[]): TShip {
    const tacticalState = {
        slots: weapons.map(weapon => ({
            card: {},
            hasBeenFullyCharged: weapon.charged,
            getParameter: (name: string) => weapon.parameters[name] ?? 0,
        })),
    };

    return new Proxy(ship, {
        get(target, property) {
            if (property === 'tacticalState') {
                return tacticalState;
            }
            const value = Reflect.get(target, property, target) as unknown;
            return typeof value === 'function' ? value.bind(target) : value;
        },
    });
}

export function createCrew(bot: BotWorld): CrewBot[] {
    return crewRoleNames.map(role => new CrewBot(role, bot));
}
