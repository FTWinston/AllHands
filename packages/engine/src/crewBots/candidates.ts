import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { shipSystems, type ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { serializeVector } from 'common-data/features/space/utils/vectors';
import { locationCardEvaluator } from 'src/ai/evaluators/helm';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import type { Rehearsal } from './rehearse';
import type { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { EvaluationContext } from 'src/ai/types';
import type { CardState } from 'src/state/CardState';
import type { GameObject } from 'src/state/GameObject';
import type { PlayerShip } from 'src/state/PlayerShip';

/** One way a card could be played just now, and how much the bot wants to (0-100, as the enemy AI's officers score things). */
export interface Play {
    cardType: CardType;
    targetType: CardTargetType;
    targetId: string;
    score: number;
    cost: number;
    /** Whether a maneuver would be cut short by it. */
    interrupts?: boolean;
}

export interface BotContext extends EvaluationContext {
    ship: PlayerShip;
    /** The ship as this station knows it: other stations' things are as it was told of them. Used by evaluators that look at them. */
    heardShip: PlayerShip;
    /** What the crew is dealing with: usually the hostile that tactical is aiming at. */
    target: GameObject | null;
    /** The nearest few ships on its own side that this station can see. */
    friends: readonly GameObject[];
}

/**
 * How a bot judges a card, which says how much its results can be trusted:
 * - judged: the card has its own `aiEvaluator`, shared with the enemy AI.
 * - rehearsed: the bot tries it out on a mock-up first (see `Rehearsals`), so knows what the card does by itself, but not what it sets up for others.
 * - aimed: the bot goes by what kind of card it is: a maneuver by where it ends up, a scan by what it finds out.
 * - never: the bot won't play it, as it takes an agreement between the crew that the bots don't have.
 */
export type Understanding = 'judged' | 'rehearsed' | 'aimed' | 'never';

const leastUnderstoodFirst = ['rehearsed', 'aimed', 'judged'] as const satisfies readonly Understanding[];

export function getUnderstanding(type: CardType): Understanding {
    const definition = getCardDefinition(type);

    if (definition.targetType === 'choice') {
        // One option that the bots won't touch, like Auto-destruct, doesn't stop them playing the others.
        const options = definition.cards.map(getUnderstanding).filter(level => level !== 'never');
        return leastUnderstoodFirst.find(level => options.includes(level)) ?? 'never';
    }

    // Asking others to confirm it, as Auto-destruct does.
    if (definition.parameters['confirmations'] !== undefined) {
        return 'never';
    }

    // The enemy AI's scan evaluator stops scanning once it knows a ship's systems, so bots aim scans their own way.
    if (definition.targetType === 'scan') {
        return 'aimed';
    }

    if (definition.aiEvaluator) {
        return 'judged';
    }

    return definition.targetType === 'location' ? 'aimed' : 'rehearsed';
}

/** What came of looking for something to do with a card. */
export interface Outlook {
    /** The plays that would do some good. */
    plays: Play[];
    /** Those the game would accept, but that the bot can see no good in. */
    pointless: Play[];
    /** Whether there was anything at all to try it on. */
    hadTargets: boolean;
}

export type Rehearse = (card: CardState, play: Pick<Play, 'cardType' | 'targetType' | 'targetId'>) => Rehearsal;

/** The least good (see `Rehearsal.gain`) that makes a card worth playing: any less is as likely to be noise. */
const minGain = 1;

function getRehearsedScore(role: string, gain: number) {
    // The helm's gains are already in the terms that its evaluators score in.
    return role === 'helm' ? gain : 20 + (gain - minGain) * 5;
}

/**
 * Look for something to do with a card.
 * @param extra What to add to each play's score for a reason that can't be seen from here, such as the encounter having dealt the card for a purpose.
 */
export function getOutlook(card: CardState, ctx: BotContext, rehearse: Rehearse, extra: number): Outlook {
    const definition = getCardDefinition(card.type);
    const outlook: Outlook = { plays: [], pointless: [], hadTargets: false };

    for (const type of definition.targetType === 'choice' ? definition.cards : [card.type]) {
        if (getUnderstanding(type) !== 'never') {
            consider(card, type, ctx, rehearse, extra, outlook);
        }
    }

    return outlook;
}

function consider(card: CardState, type: CardType, ctx: BotContext, rehearse: Rehearse, extra: number, outlook: Outlook) {
    const definition = getCardDefinition(type);
    const cost = type === card.type ? card.getParameter('cost') : (definition.parameters['cost'] ?? 0);

    const evaluator = definition.targetType === 'location' ? locationCardEvaluator(type) : definition.targetType === 'scan' ? undefined : definition.aiEvaluator;
    if (evaluator) {
        const evaluationContext = definition.targetType === 'location' ? { ...ctx, ship: ctx.heardShip } : ctx;
        const plays = evaluator(card, evaluationContext).flatMap(({ action, score, interrupts }) => (action.kind === 'playCard'
            ? [{ cardType: type, targetType: action.targetType, targetId: action.targetId, score: score + extra, cost, interrupts }]
            : []));
        if (plays.length > 0) {
            outlook.hadTargets = true;
            outlook.plays.push(...plays);
            return;
        }

        // Its evaluator sees no reason to play it just now. For anything but a maneuver, which it would have tried out itself, there may still be some good in it.
        if (definition.targetType === 'location') {
            outlook.hadTargets = true;
            outlook.pointless.push(...getTargets(type, ctx).map(({ targetId }) => ({ cardType: type, targetType: definition.targetType, targetId, score: 0, cost })));
            return;
        }
    }

    const system = ctx.system.system;
    for (const { targetId, base } of definition.targetType === 'scan' ? getScans(card, ctx) : getTargets(type, ctx)) {
        outlook.hadTargets = true;
        const play: Play = { cardType: type, targetType: definition.targetType, targetId, score: 0, cost };

        // Something it can tell the worth of without trying it.
        if (base?.certain) {
            outlook.plays.push({ ...play, score: base.score + extra });
            continue;
        }

        // It can't be tried yet, but is worth the power if it's worth anything.
        if (cost > ctx.system.powerLevel) {
            outlook.plays.push({ ...play, score: hopefulScore + extra });
            continue;
        }

        const { accepted, gain } = rehearse(card, play);
        const score = getRehearsedScore(system, gain) + (base?.score ?? 0);
        if (accepted && (gain >= minGain || base)) {
            outlook.plays.push({ ...play, score: score + extra });
        } else if (extra > 0) {
            // What it's for may be something that a mock-up can't show, so it's worth trying anyway.
            outlook.plays.push({ ...play, score: Math.max(0, accepted ? score : 0) + extra });
        } else if (accepted) {
            outlook.pointless.push(play);
        }
    }
}

/** What to score a card that there isn't the power for: enough to ask for it. */
const hopefulScore = 25;

/** Something to play a card on. `base` is what's added to the score for what a rehearsal can't show, or if `certain`, the whole of it. */
interface Target {
    targetId: string;
    base?: { score: number; certain?: boolean };
}

function getTargets(type: CardType, ctx: BotContext): Target[] {
    const definition = getCardDefinition(type);

    switch (definition.targetType) {
        case 'no-target':
            return [{ targetId: '' }];
        case 'enemy':
            return ctx.target ? [{ targetId: ctx.target.id }] : [];
        case 'ship':
            return [
                ...ctx.target && definition.targetRelationship !== 'friendly' ? [ctx.target] : [],
                ...definition.targetRelationship !== 'hostile' ? ctx.friends : [],
            ].map(({ id }) => ({ targetId: id }));
        case 'location': {
            // Somewhere a little way ahead.
            const { x, y, angle } = ctx.ship.getPosition(ctx.currentTime);
            return [{ targetId: serializeVector({ x: x + Math.cos(angle) * 3, y: y - Math.sin(angle) * 3 }) }];
        }
        case 'weapon':
            return ctx.ship.tacticalState.slots.filter(slot => slot.card !== null).map(({ id }) => ({ targetId: id }));
        case 'weapon-slot':
            return ctx.ship.tacticalState.slots.filter(slot => slot.card === null).map(({ id }) => ({ targetId: id }));
        case 'system':
            return [...ctx.ship.engineerState.systems].flatMap((tile) => {
                if (!definition.choosesCard) {
                    return [{ targetId: tile.system }];
                }

                const { hand, deck } = tile.systemState;
                const choices = definition.choosesCard === 'damaged'
                    ? [...hand, ...deck].filter(candidate => candidate.isDamaged)
                    : deck.slice(1).filter(candidate => !candidate.isDamaged);
                return choices.slice(0, 1).map(({ id }) => ({ targetId: `${tile.system}:${id}` }));
            });
        case 'scan':
        case 'choice':
            // Scans are aimed (see `getScans`), and it's a choice's options that are played.
            return [];
    }
}

const scannedFields = { helm: 'scannedHelm', tactical: 'scannedTactical', science: 'scannedScience', engineer: 'scannedEngineer' } as const satisfies Record<CrewRoleName, string>;

/**
 * What science could do with a scan card: scan a slot of the target it doesn't know, or the system it's scanning again, for what the card does to it;
 * read that system's hand or find its vulnerability; or load the card into the deflector. Science sees all that this looks at.
 */
function getScans(card: CardState, ctx: BotContext): Target[] {
    const out: Target[] = [];
    const science = ctx.ship.scienceState;
    const { target } = ctx;

    if (target && 'hullState' in target) {
        const order = science.systemOrderByTarget.get(target.id)?.order;
        for (let slot = 0; slot < crewRoleNames.length; slot++) {
            if (!order?.[slot]) {
                out.push({ targetId: `target/${target.id}/${slot}`, base: { score: 50 - slot, certain: true } });
            }
        }

        for (const role of crewRoleNames) {
            const scan = science[scannedFields[role]];
            if (scan?.targetId !== target.id) {
                continue;
            }

            out.push({ targetId: `target/${target.id}/${scan.scannedSystemIndex}` });
            if (!scan.hand) {
                out.push({ targetId: `hand/${target.id}/${role}`, base: { score: 5 } });
            }
            if (science.canFindVulnerability) {
                out.push({ targetId: `vuln/${target.id}/${role}`, base: { score: 5 } });
            }
        }
    }

    const definition = getCardDefinition(card.type);
    if (definition.targetType === 'scan') {
        const slots = [
            ['modifier', definition.deflectorModifier, science.modifierSlotCard],
            ['substance', definition.deflectorSubstance, science.substanceSlotCard],
            ['delivery', definition.deflectorDelivery, science.deliverySlotCard],
        ] as const;
        const loaded = slots.filter(([, , slotCard]) => slotCard !== null).length;

        for (const [slot, property, slotCard] of slots) {
            if (property && !slotCard && target) {
                // One that's been started is worth finishing, and one that opens up the system being scanned is worth more.
                const matches = science.identifiedVulnerability?.includes(property);
                out.push({ targetId: `deflector/${slot}`, base: { score: (loaded > 0 ? 36 : 28) + (matches ? 8 : 0), certain: true } });
            }
        }
    }

    return out;
}

/** The crew systems that science has found on a ship, in the order they appear on its scan. */
export function getScanOrder(ship: PlayerShip, targetId: string): (CrewRoleName | null)[] {
    const order = ship.scienceState.systemOrderByTarget.get(targetId)?.order ?? [];
    return Array.from(order, index => (index ? shipSystems[index] as Exclude<ShipSystem, 'hull' | 'reactor'> : null));
}
