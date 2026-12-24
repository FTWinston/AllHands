import { ShipSystem, shipSystems } from '../../ships/types/ShipSystem';
import { getReactorCardTypeForSystem } from './getReactorCardTypeForSystem';
import { isReactorFeedTrait, parseReactorFeedTrait } from './reactorFeedTraits';
import type { CardType } from './cardDefinitions';

/**
 * Every system that draws a card when a reactor card is played, given its type and the extra traits it has gained:
 * its own, unless it's been rerouted to another, and any it's been split to. A damaged card isn't played, so whatever it would feed gets nothing.
 */
export function getSystemsFedByReactorCard(type: CardType, extraTraits: Iterable<string>): ShipSystem[] {
    const feeds = [...extraTraits].filter(isReactorFeedTrait).map(parseReactorFeedTrait);

    const mainSystem = feeds.find(feed => feed.kind === 'rerouted')?.system
        ?? shipSystems.find(system => getReactorCardTypeForSystem(system) === type);
    const splitSystems = feeds.filter(feed => feed.kind === 'split').map(feed => feed.system);

    return mainSystem ? [mainSystem, ...splitSystems] : splitSystems;
}
