import { cardDefinitions, type CardType, type WeaponSlotTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { defaultPlayerShip, playerShips } from 'common-data/features/ships/utils/playerShips';
import { getCardDefinition as getEngineCardDefinition } from 'src/cards/getEngineCardDefinition';
import type { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import type { CardRangeExtras, CardRangeSetup } from 'common-data/features/cards/types/CardRangeInfo';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';

/** The order the card range goes through the systems in: the crew's, then those whose cards play themselves. */
export const cardRangeSystemOrder: readonly ShipSystem[] = ['helm', 'tactical', 'science', 'engineer', 'hull', 'reactor'];

/** How many cards that build up what a card needs are dealt alongside it, at most. */
const maxHelpers = 2;

/** How many cards are dealt alongside the card being tried in all, at most, leaving room for it in a hand of five. */
const maxDealtWith = 4;

/**
 * Cards dealt with a tactical weapon, to spend on its meter as charge: another weapon, and a couple of modifiers that can also be tried on it, as they go on any weapon.
 * The first three (other than the weapon itself) are worth enough charge to load any weapon, which takes up to 12.
 */
const chargeForWeapon: readonly CardType[] = ['photonicCannon', 'overcharge', 'fullSpread', 'precisionFocus'];

/**
 * Cards dealt with a tactical modifier, as the weapon loaded for it needs charging: a weapon to spend as charge, and a couple more modifiers,
 * worth at least 10 charge between them, which is more than enough to load the Laser Cannon put in the slot.
 */
const chargeForModifier: readonly CardType[] = ['fusionTorpedo', 'overcharge', 'fullSpread', 'precisionFocus'];

/** Cards that need targets that shoot, which can't be told from their definitions. */
const needEnemiesFiring: ReadonlySet<CardType> = new Set<CardType>(['flare']);

/** Cards that can't be played without another having been played first, which can't be told from what they want, as they build that up themselves. */
const neededFirst: Partial<Record<CardType, readonly CardType[]>> = {
    // It adds to the Lock on a ship that's already locked.
    holdFire: ['acquireLock'],
};

/** Weapons made ready for a card that's about Lock, which does nothing without weapons to fire: one with a few shots, and one with a big one. */
const weaponsForLock: readonly WeaponSlotTargetedCardType[] = ['laserCannon', 'fusionTorpedo'];

/** The weapon made ready alongside the one that a card goes on, if it needs something to be wrong with the system it's aimed at. */
const weaponsForSabotage: readonly WeaponSlotTargetedCardType[] = ['ionProjector'];

/** The parameters of cards that make shots more accurate, which can't be seen to do anything unless they'd otherwise miss sometimes. */
const accuracyParameters = ['accuracy', 'accuracyIncrease', 'accuracyPerShot', 'accuracyPerLevel', 'accuracyPerMomentum'] as const;

export function getCardRangeDefinition(cardType: CardType): CardDefinition {
    return (cardDefinitions as Record<CardType, CardDefinition>)[cardType];
}

/**
 * Every card the card range goes through, system by system, each system's in the order they're defined.
 * A choice card's options are left out, as they're tried out by playing the choice card.
 */
export function getCardRangeCardTypes(): CardType[] {
    const all = Object.keys(cardDefinitions) as CardType[];

    const options = new Set<CardType>(all.flatMap((cardType) => {
        const definition = getCardRangeDefinition(cardType);
        return definition.targetType === 'choice' ? definition.cards : [];
    }));

    return all
        .filter(cardType => !options.has(cardType))
        .sort((a, b) => cardRangeSystemOrder.indexOf(getCardRangeDefinition(a).system) - cardRangeSystemOrder.indexOf(getCardRangeDefinition(b).system));
}

/** What's set up for a card on top of the chosen setup, as far as what it needs can be told from its definition. */
export function getCardRangeExtras(cardType: CardType): CardRangeExtras {
    const definition = getCardRangeDefinition(cardType);
    const loadWeapon = definition.targetType === 'weapon';
    const synergy = getEngineCardDefinition(cardType).synergy;
    const wantsSabotage = loadWeapon && !!synergy?.wants?.includes('sabotage');
    const isAboutLock = definition.system === 'tactical' && !loadWeapon && definition.targetType !== 'weapon-slot'
        && !!(synergy?.wants?.includes('lock') || synergy?.provides?.includes('lock'));
    const readyWeapons = isAboutLock ? weaponsForLock : wantsSabotage ? weaponsForSabotage : [];

    return {
        loadWeapon,
        ally: definition.targetType === 'ship' && definition.targetRelationship === 'friendly',
        damageSystems: definition.system === 'engineer' && (definition.targetType === 'system' || definition.targetType === 'choice'),
        enemiesFire: needEnemiesFiring.has(cardType),
        readyWeapons: [...readyWeapons],
        targetsEvade: accuracyParameters.some(parameter => parameter in definition.parameters),
        systemsIdentified: wantsSabotage,
        extraPower: Math.max(0, definition.parameters.cost - getStartingPower(definition.system)),
        // What's needed to charge a weapon comes first, as the card can't be tried without it.
        helpers: [...new Set([...getChargeHelpers(cardType), ...neededFirst[cardType] ?? [], ...getHelpers(cardType)])]
            .filter(helper => !(readyWeapons as readonly CardType[]).includes(helper))
            .slice(0, maxDealtWith),
    };
}

/** The power a system starts a game with, on the ship that's used unless another is chosen: one for each of the reactor's cards for it. */
function getStartingPower(system: ShipSystem): number {
    const reactorCard = `reactorPower${system[0].toUpperCase()}${system.slice(1)}`;
    return playerShips[defaultPlayerShip].reactor.cards.filter(cardType => cardType === reactorCard).length;
}

/** For a tactical weapon or modifier, cards to charge the weapon with (see `chargeForWeapon` and `chargeForModifier`), other than the card itself. */
function getChargeHelpers(cardType: CardType): CardType[] {
    const { system, targetType } = getCardRangeDefinition(cardType);
    if (system !== 'tactical') {
        return [];
    }

    const cards = targetType === 'weapon-slot' ? chargeForWeapon : targetType === 'weapon' ? chargeForModifier : [];
    return cards.filter(candidate => candidate !== cardType).slice(0, 3);
}

/**
 * Cards of the same crew member's that build up what this card wants (see `CardSynergy`), such as Momentum for a card that spends it.
 * Those that only build it up, without wanting anything themselves, and that are named for what they build (a `momentum` parameter, say) come first.
 */
function getHelpers(cardType: CardType): CardType[] {
    const wants = getEngineCardDefinition(cardType).synergy?.wants ?? [];
    if (wants.length === 0) {
        return [];
    }

    const system = getCardRangeDefinition(cardType).system;
    const score = (candidate: CardType) => {
        const parameters = getCardRangeDefinition(candidate).parameters as Record<string, unknown>;
        return wants.some(tag => tag in parameters) ? 0 : 1;
    };

    return getCardRangeCardTypes()
        .filter((candidate) => {
            if (candidate === cardType || getCardRangeDefinition(candidate).system !== system) {
                return false;
            }
            const synergy = getEngineCardDefinition(candidate).synergy;
            return !synergy?.wants?.length && !!synergy?.provides?.some(tag => wants.includes(tag));
        })
        .sort((a, b) => score(a) - score(b))
        .slice(0, maxHelpers);
}

/** The setup a card is tried out with: the one chosen, with whatever the card needs on top, and a friendly ship whenever the targets go for one. */
export function getEffectiveSetup(setup: CardRangeSetup, extras: CardRangeExtras): CardRangeSetup {
    return {
        enemyMove: setup.enemyMove,
        enemiesFire: setup.enemiesFire || extras.enemiesFire,
        ally: setup.ally || extras.ally || setup.enemyMove === 'attackAlly',
        damageSystems: setup.damageSystems || extras.damageSystems,
    };
}
