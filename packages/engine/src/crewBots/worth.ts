import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { getSystemEffectDefinition } from 'src/effects/getEngineSystemEffectDefinition';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import type { Ship } from 'src/state/Ship';
import type { EngineerSystemTile } from 'src/state/systems/engineer/EngineerSystemTile';

/**
 * What a ship's condition is worth, in points. None of it is about any particular card: a card is only worth what it does to these things.
 * They're rough, and only have to put a sensible player's choices in a sensible order.
 */
export const worth = {
    /** Each level of power that a crew system has a use for: one of its cards costs that much, or it has asked for it. */
    neededPower: 5,
    askedForPower: 9,
    /** Each level beyond what it has a use for. */
    sparePower: 1.5,
    hullPower: 4,
    reactorPower: 5,
    /** The first card a system could play, and the next ones: a choice matters most when there isn't one. */
    playableCards: [4, 3, 2, 1, 1],
    /** A card a system holds but can't yet afford. */
    heldCard: 0.5,
    /** Any working card in the hand of whoever is deciding. What each is worth to them is what playing it does, so this is only for having a choice. */
    ownCard: 1.5,
    damagedCard: -2.5,
    criticalCard: -5,
    hullHealth: 4,
    /** A system with nothing left working is out. */
    systemOut: -25,
    fullShields: 30,
    /** An effect that's good or bad for a system, by itself, and once it's at its highest level. What it does to power, cards and so on counts for itself. */
    effect: 1,
    effectAtMost: 5,
    /** Levels of an effect that has no highest count as this many of it at most. */
    unlimitedLevels: 10,
};

/** What each crew system has asked for: the power level it needs. */
export type Requests = ReadonlyMap<ShipSystem, { desiredLevel: number }>;

const noRequests: Requests = new Map();

/** How much power a crew system can use: enough for the dearest card in its hand, or next in its deck, or what it has asked for. */
function getUsefulPower(tile: EngineerSystemTile, requests: Requests) {
    const { hand, deck } = tile.systemState;
    const costs = [...hand, ...deck.slice(0, 1)].filter(card => !card.isDamaged).map(card => card.getParameter('cost'));
    return Math.max(0, requests.get(tile.system)?.desiredLevel ?? 0, ...costs);
}

function getPowerWorth(tile: EngineerSystemTile, requests: Requests) {
    const { powerLevel } = tile.systemState;
    if (tile.system === 'hull') {
        return powerLevel * worth.hullPower;
    }
    if (tile.system === 'reactor') {
        return powerLevel * worth.reactorPower;
    }

    const useful = Math.min(powerLevel, getUsefulPower(tile, requests));
    const each = requests.has(tile.system) ? worth.askedForPower : worth.neededPower;
    return useful * each + (powerLevel - useful) * worth.sparePower;
}

function getCardWorth(tile: EngineerSystemTile, isOwn: boolean) {
    const { hand, powerLevel } = tile.systemState;
    const working = hand.filter(card => !card.isDamaged && !card.hasTrait('unplayable'));
    if (isOwn) {
        return working.length * worth.ownCard;
    }

    const playable = working.filter(card => card.getParameter('cost') <= powerLevel).length;
    return worth.playableCards.slice(0, playable).reduce((total, value) => total + value, 0) + (working.length - playable) * worth.heldCard;
}

function getHealthWorth({ systemState, system }: EngineerSystemTile) {
    const { damaged, critical } = systemState.getDamageBreakdown();
    if (system === 'hull') {
        return systemState.health * worth.hullHealth;
    }
    return damaged * worth.damagedCard + critical * worth.criticalCard + (systemState.health <= 0 && systemState.maxHealth > 0 ? worth.systemOut : 0);
}

/** What the effects on a system are worth by themselves: something for being there, and more for each level. */
export function getEffectsWorth(tile: EngineerSystemTile) {
    let total = 0;
    for (const { type, level } of tile.effects) {
        const { category, usesLevels, maxLevel } = getSystemEffectDefinition(type);
        const sign = category === SystemEffectCategory.Positive ? 1 : category === SystemEffectCategory.Negative ? -1 : 0;
        const extent = usesLevels ? Math.min(1, level / (maxLevel ?? worth.unlimitedLevels)) : 0;
        total += sign * (worth.effect + extent * (worth.effectAtMost - worth.effect));
    }
    return total;
}

/** What a ship's whole condition is worth to its crew, or to one of them who's deciding what to play. */
export function getShipWorth(ship: Ship, player: CrewRoleName | null = null, requests: Requests = noRequests) {
    const { shield, maxShield } = ship.hullState;
    let total = maxShield > 0 ? worth.fullShields * shield / maxShield : 0;

    for (const tile of ship.engineerState.systems) {
        const isCrew = (crewRoleNames as readonly string[]).includes(tile.system);
        total += getPowerWorth(tile, requests) + getHealthWorth(tile) + getEffectsWorth(tile) + (isCrew ? getCardWorth(tile, tile.system === player) : 0);
    }

    return total;
}
