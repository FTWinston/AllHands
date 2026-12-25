import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { defaultMaxDeckSize } from 'common-data/features/ships/utils/antimatter';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { getCardSynergy, type SynergyTag } from 'src/cards/cardSynergies';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';

/** How many of tactical's starting weapons a style deck keeps, as a deck without weapons can't fight. */
const minWeapons = 3;

export function startingDeck(role: CrewRoleName): CardType[] {
    return [...playerShipSetup[role].cards];
}

/**
 * A deck for a station, from a description of it:
 * - `starting`: what the ship starts with.
 * - `tag:<synergy tag>`: the cards a shop could sell that provide or want the tag, as many as a deck can hold, made up to the starting deck's size with starting cards.
 * - `cards:<type>,<type>,...`: exactly those.
 */
export function buildDeck(role: CrewRoleName, spec: string): CardType[] {
    if (spec === 'starting') {
        return startingDeck(role);
    }

    if (spec.startsWith('cards:')) {
        return spec.substring('cards:'.length).split(',').map((type) => {
            if (!(type in cardDefinitions) || getCardDefinition(type as CardType).system !== role) {
                throw new Error(`Not a ${role} card: ${type}`);
            }
            return type as CardType;
        });
    }

    if (spec.startsWith('tag:')) {
        const tag = spec.substring('tag:'.length) as SynergyTag;
        const tagged = getShopCardTypes(role).filter((type) => {
            const { provides, wants } = getCardSynergy(type);
            return provides.includes(tag) || wants.includes(tag);
        });
        if (tagged.length === 0) {
            throw new Error(`No ${role} card provides or wants ${tag}`);
        }

        const starting = startingDeck(role);
        const weapons = starting.filter(type => getCardDefinition(type).targetType === 'weapon-slot').slice(0, minWeapons);
        const rest = [...starting];
        for (const weapon of weapons) {
            rest.splice(rest.indexOf(weapon), 1);
        }

        const deck = [...weapons, ...tagged].slice(0, defaultMaxDeckSize);
        const size = Math.max(starting.length, deck.length);
        return [...deck, ...rest.filter(type => !deck.includes(type))].slice(0, size);
    }

    throw new Error(`Unknown deck: ${spec}`);
}

export function buildDecks(specs: Partial<Record<CrewRoleName, string>>): Record<CrewRoleName, CardType[]> {
    return Object.fromEntries(crewRoleNames.map(role => [role, buildDeck(role, specs[role] ?? 'starting')])) as Record<CrewRoleName, CardType[]>;
}
