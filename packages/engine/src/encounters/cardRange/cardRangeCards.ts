import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getCardDefinition as getEngineCardDefinition } from 'src/cards/getEngineCardDefinition';
import type { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import type { CardRangeExtras, CardRangeSetup } from 'common-data/features/cards/types/CardRangeInfo';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import type { SynergyTag } from 'src/cards/CardSynergy';

/** The order the card range goes through the systems in: the crew's, then those whose cards play themselves. */
export const cardRangeSystemOrder: readonly ShipSystem[] = ['helm', 'tactical', 'science', 'engineer', 'hull', 'reactor'];

/** How many cards that build up what a card needs are dealt alongside it, at most. */
const maxHelpers = 2;

/** Cards that need targets that shoot, which can't be told from their definitions. */
const needEnemiesFiring: ReadonlySet<CardType> = new Set<CardType>(['flare']);

/** What a loaded weapon already gives the card it's loaded for, so nothing more is dealt for it. */
const weaponTags: readonly SynergyTag[] = ['energyWeapon', 'torpedoWeapon'];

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

    return {
        loadWeapon,
        ally: definition.targetType === 'ship' && definition.targetRelationship === 'friendly',
        damageSystems: definition.system === 'engineer' && (definition.targetType === 'system' || definition.targetType === 'choice'),
        enemiesFire: needEnemiesFiring.has(cardType),
        helpers: getHelpers(cardType, loadWeapon ? weaponTags : []),
    };
}

/**
 * Cards of the same crew member's that build up what this card wants (see `CardSynergy`), such as Momentum for a card that spends it.
 * Those that only build it up, without wanting anything themselves, and that are named for what they build (a `momentum` parameter, say) come first.
 */
function getHelpers(cardType: CardType, alreadyGiven: readonly SynergyTag[]): CardType[] {
    const wants = (getEngineCardDefinition(cardType).synergy?.wants ?? []).filter(tag => !alreadyGiven.includes(tag));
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
